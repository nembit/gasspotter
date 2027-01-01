/** Folder the site is served from, such as "/gasspotter" on GitHub Pages. Empty at a domain's root. */
const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Next.js adds the folder to its own links. Addresses we build ourselves need this. */
export const withBase = (path: string) => BASE + path;
