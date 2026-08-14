import { existsSync } from "node:fs";
import path, { join } from "node:path";

export function parseHostReadyLine(line: string): string | null {
  const match = line.match(/OpenTavi (http:\/\/127\.0\.0\.1:\d+)\b/);
  return match?.[1] ?? null;
}

export function isAllowedNavigation(url: string, hostOrigin: string): boolean {
  if (url.startsWith("devtools://") || url.startsWith("chrome-devtools://")) {
    return true;
  }
  try {
    const parsed = new URL(url);
    const host = new URL(hostOrigin);
    return parsed.origin === host.origin;
  } catch {
    return false;
  }
}

export function isElectronBinary(execPath: string): boolean {
  return /electron/i.test(execPath.replaceAll("\\", "/"));
}

/**
 * Find the real node to spawn the host with, given a PATH written for
 * `platform`.
 *
 * Every path decision here follows the `platform` argument, never the host the
 * code happens to run on. Using `node:path`'s bare `delimiter` and `join` made
 * the argument decorative: a Windows PATH split on a Linux runner turned
 * "C:\nodejs" into ["C", "\nodejs"] and the lookup returned null. That is why
 * CI was red from the day the remote went up (#80) — Windows-green,
 * Linux-broken, and it would have hit any macOS or Linux contributor too.
 */
export function hostNodePath(
  execPath: string,
  pathEnv: string,
  platform: string,
  exists: (p: string) => boolean = existsSync,
): string | null {
  if (!isElectronBinary(execPath)) return execPath;
  const windows = platform === "win32";
  const name = windows ? "node.exe" : "node";
  const { join: joinFor, delimiter: delimiterFor } = windows
    ? path.win32
    : path.posix;
  for (const dir of pathEnv.split(delimiterFor)) {
    if (!dir) continue;
    const candidate = joinFor(dir, name);
    if (exists(candidate)) return candidate;
  }
  return null;
}

export function resolveHostLayout(input: {
  packaged: boolean;
  resourcesPath: string;
  repoRoot: string;
}): { bin: string; staticDir: string; cwd: string } {
  const root = input.packaged
    ? join(input.resourcesPath, "host")
    : input.repoRoot;
  return {
    bin: join(root, "apps", "web", "bin", "opentavi.mjs"),
    staticDir: join(root, "apps", "web", "ui"),
    cwd: root,
  };
}

export function hostArgs(input: {
  bin: string;
  port: number;
  homeDir: string;
  staticDir: string;
}): string[] {
  return [
    input.bin,
    "--port",
    String(input.port),
    "--home",
    input.homeDir,
    "--static",
    input.staticDir,
  ];
}

export function relinkRequest(
  hostUrl: string,
  workspaceId: string,
  projectRootPath: string,
): {
  url: string;
  init: { method: string; headers: Record<string, string>; body: string };
} {
  return {
    url: `${hostUrl.replace(/\/$/, "")}/api/workspaces/${encodeURIComponent(workspaceId)}/relink`,
    init: {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ projectRootPath }),
    },
  };
}

export function windowWebPreferences(): {
  contextIsolation: true;
  nodeIntegration: false;
  sandbox: true;
} {
  return {
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  };
}

export function contentSecurityPolicy(hostOrigin: string): string {
  const origin = hostOrigin.replace(/\/$/, "");
  return [
    `default-src 'self' ${origin}`,
    `connect-src 'self' ${origin}`,
    `script-src 'self' ${origin}`,
    `style-src 'self' 'unsafe-inline' ${origin}`,
    `img-src 'self' data: ${origin}`,
    "object-src 'none'",
    "frame-ancestors 'none'",
  ].join("; ");
}
