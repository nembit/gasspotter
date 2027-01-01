// Lets the app open without a connection, so the fill-up log and tools keep working.
// Stores only this app's own page and files. Searches, prices and map data are never stored.
const CACHE = "gas-shell-v2";
// The folder the site is served from, ending in a slash. Differs on GitHub Pages.
const HOME = new URL(self.registration.scope).pathname;
const SCREENS = ["", "?view=log", "?view=log&add=1", "?view=tools", "?view=settings"].map((query) => HOME + query);

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith("gas-shell-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// The page's first load happens before this worker exists, so it sends the list of files it used.
self.addEventListener("message", (event) => {
  if (!Array.isArray(event.data?.files)) return;
  event.waitUntil(
    caches.open(CACHE).then((cache) => 
      Promise.allSettled([...SCREENS, ...event.data.files.filter(isShellFile)].map((url) => cache.add(url))),
    ),
  );
});

/** These never change, because a new version gets a new name. */
const isNamedByContent = (url) => url.pathname.startsWith(`${HOME}_next/static/`);

const isShellFile = (address) => {
  const url = new URL(address, self.location.origin);
  return url.origin === self.location.origin && (url.pathname === HOME || isNamedByContent(url) || url.pathname.startsWith(`${HOME}vendor/`));
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !isShellFile(request.url)) return;
  if (request.mode === "navigate") {
    // Always the newest page when online.
    const { pathname, search } = new URL(request.url);
    const screen = SCREENS.includes(pathname + search) ? pathname + search : HOME;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && screen === pathname + search) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put(screen, copy)));
          }
          return response;
        })
        .catch(async () => (await caches.match(screen)) ?? Response.error()),
    );
  } else if (isNamedByContent(new URL(request.url))) {
    event.respondWith(
      caches.match(request).then(
        (saved) =>
          saved ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
            }
            return response;
          }),
      ),
    );
  } else {
    // The map's worker file and the place list: newest when online, saved copy otherwise.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) ?? Response.error()),
    );
  }
});
