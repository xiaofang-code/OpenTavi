/**
 * Start Vite with the same resolver as tests (tsx).
 * Native Node ESM cannot map NodeNext `./foo.js` specifiers back to `foo.ts`.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const webRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const require = createRequire(join(webRoot, "package.json"));
const tsx = pathToFileURL(require.resolve("tsx")).href;
const vite = join(dirname(require.resolve("vite/package.json")), "bin", "vite.js");

const child = spawn(
  process.execPath,
  ["--import", tsx, vite, ...process.argv.slice(2)],
  { stdio: "inherit", cwd: webRoot },
);
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
