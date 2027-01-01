// Lets the app open without a connection, so the fill-up log and tools keep working.
// Stores only this app's own page and files. Searches, prices and map data are never stored.
const CACHE = "gas-shell-v1";
const SCREENS = ["/", "/?view=log", "/?view=log&add=1", "/?view=tools", "/?view=settings"];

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

const isShellFile = (address) => {
  const url = new URL(address, self.location.origin);
  return url.origin === self.location.origin && (url.pathname === "/" || url.pathname.startsWith("/_next/static/"));
};

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !isShellFile(request.url)) return;
  if (request.mode === "navigate") {
    // Always the newest page when online.
    const { pathname, search } = new URL(request.url);
    const screen = SCREENS.includes(pathname + search) ? pathname + search : "/";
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
  } else if (new URL(request.url).pathname.startsWith("/_next/static/")) {
    // File names change with their content, so a saved copy is never out of date.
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
  }
});
