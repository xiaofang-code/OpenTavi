import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createWebHost } from "./host.js";

export const DEFAULT_PORT = 8787;

export function parseCli(
  argv: string[],
  env: NodeJS.ProcessEnv,
): {
  port: number;
  open: boolean;
  homeDir: string;
  staticDir: string;
} {
  const webRoot = dirname(dirname(fileURLToPath(import.meta.url)));
  let port = Number(env.OPENTAVI_PORT ?? DEFAULT_PORT);
  let open = env.OPENTAVI_OPEN === "1";
  let homeDir = env.OPENTAVI_HOME ?? join(homedir(), ".opentavi");
  let staticDir = join(webRoot, "ui");
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port" && argv[i + 1]) {
      port = Number(argv[i + 1]);
      i += 1;
    } else if (arg === "--open") {
      open = true;
    } else if (arg === "--home" && argv[i + 1]) {
      homeDir = argv[i + 1];
      i += 1;
    } else if (arg === "--static" && argv[i + 1]) {
      staticDir = argv[i + 1];
      i += 1;
    }
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`invalid port: ${port}`);
  }
  return { port, open, homeDir, staticDir };
}

export function missingDistMessage(staticDir: string): string {
  return `frontend bundle missing at ${staticDir}. Run: npm run build -w @opentavi/web`;
}

export async function startWorkbench(options: {
  port: number;
  open: boolean;
  homeDir: string;
  staticDir: string;
  openUrl?: (url: string) => void;
}): Promise<{ url: string; close: () => Promise<void> }> {
  if (!existsSync(options.staticDir)) {
    throw new Error(missingDistMessage(options.staticDir));
  }
  try {
    const host = await createWebHost({
      port: options.port,
      homeDir: options.homeDir,
      staticDir: options.staticDir,
    });
    if (options.open) options.openUrl?.(host.url);
    return host;
  } catch (err) {
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (code === "EADDRINUSE") {
      throw new Error(
        `port ${options.port} is in use. Set OPENTAVI_PORT or pass --port.`,
      );
    }
    throw err;
  }
}
