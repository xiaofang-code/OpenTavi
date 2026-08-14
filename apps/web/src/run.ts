import { spawn } from "node:child_process";
import { parseCli, startWorkbench } from "./cli.js";

function openUrl(url: string): void {
  const cmd =
    process.platform === "win32"
      ? "cmd"
      : process.platform === "darwin"
        ? "open"
        : "xdg-open";
  const args = process.platform === "win32" ? ["/c", "start", "", url] : [url];
  spawn(cmd, args, { detached: true, stdio: "ignore" }).unref();
}

const options = parseCli(process.argv.slice(2), process.env);
const host = await startWorkbench({ ...options, openUrl });
console.log(`OpenTavi ${host.url}`);

async function stop(): Promise<void> {
  await host.close();
  process.exitCode = 0;
}

process.on("SIGINT", () => {
  void stop();
});
process.on("SIGTERM", () => {
  void stop();
});
