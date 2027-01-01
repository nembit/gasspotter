import { KEYS } from "./backup";

export const DARK = "(prefers-color-scheme: dark)";

/** Runs before the first paint, so a chosen theme never flashes the other one. */
export const themeScript = `try{var t=(JSON.parse(localStorage.getItem("${KEYS.settings}"))||{}).theme}catch(e){}document.documentElement.dataset.theme=t==="light"||t==="dark"?t:matchMedia("${DARK}").matches?"dark":"light"`;
