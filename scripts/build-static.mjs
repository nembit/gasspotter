// Builds the site without a server into out/. Usage: npm run build:static -- /folder
import { spawnSync } from "node:child_process";

const base = process.argv[2] ?? process.env.NEXT_PUBLIC_BASE_PATH ?? "";
if (base && !/^\/[\w-]+$/.test(base)) throw new Error('The folder should look like "/gasspotter"');
const env = { ...process.env, NEXT_PUBLIC_STATIC_DEMO: "1", NEXT_PUBLIC_BASE_PATH: base };
const { status } = spawnSync("npm run build", { env, stdio: "inherit", shell: true });
process.exit(status ?? 1);
