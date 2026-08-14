/**
 * Gate: the workbench can start. Typecheck/tsx tests can be green while
 * `npm run dev:web` cannot load workspace packages (see #68).
 *
 *   npm run smoke:web
 *
 * Host: real createWebHost on port 0, GET /api/workspaces and /api/models.
 * Vite path: the same tsx loader as apps/web/scripts/vite.mjs must resolve
 * @opentavi/event-bus (native Node ESM cannot — that was the crash).
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

export const HOST_PATHS = ["/api/workspaces", "/api/models"];

export function failedChecks(results) {
  return results.filter((row) => !row.ok);
}

export function formatFailures(results) {
  return failedChecks(results)
    .map((row) => `${row.name}: ${row.detail}`)
    .join("\n");
}

export async function probeHost(
  baseUrl,
  fetchImpl = fetch,
  paths = HOST_PATHS,
) {
  const results = [];
  for (const pathname of paths) {
    try {
      const res = await fetchImpl(new URL(pathname, `${baseUrl}/`), {
        signal: AbortSignal.timeout(4000),
      });
      results.push({
        name: `GET ${pathname}`,
        ok: res.status === 200,
        detail: `status ${res.status}`,
      });
    } catch (err) {
      results.push({
        name: `GET ${pathname}`,
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return results;
}

export function viteResolveCommand(root, tsxHref) {
  return {
    execPath: process.execPath,
    args: [
      "--import",
      tsxHref,
      "--input-type=module",
      "-e",
      "await import('@opentavi/event-bus')",
    ],
    cwd: path.join(root, "apps", "web"),
  };
}

export function viteResolveResult(spawned) {
  const detail = (spawned.stderr || spawned.stdout || "").trim();
  return {
    name: "tsx resolve @opentavi/event-bus",
    ok: spawned.status === 0,
    detail: spawned.status === 0 ? "ok" : detail || `exit ${spawned.status}`,
  };
}

export async function runHostSmoke(createHost, homeDir) {
  const host = await createHost({ homeDir, port: 0 });
  try {
    return await probeHost(host.url);
  } finally {
    await host.close();
  }
}

async function run(root) {
  const require = createRequire(path.join(root, "package.json"));
  const tsxHref = pathToFileURL(require.resolve("tsx")).href;
  const cmd = viteResolveCommand(root, tsxHref);
  const vite = viteResolveResult(
    spawnSync(cmd.execPath, cmd.args, {
      cwd: cmd.cwd,
      encoding: "utf8",
      timeout: 8000,
    }),
  );

  const { createWebHost } = await import(
    pathToFileURL(path.join(root, "apps", "web", "src", "host.ts")).href
  );
  const homeDir = mkdtempSync(path.join(tmpdir(), "ot-smoke-"));
  const hostResults = await runHostSmoke(createWebHost, homeDir);
  const results = [vite, ...hostResults];
  const failed = failedChecks(results);
  if (failed.length) {
    console.error(
      `smoke:web failed (${failed.length}):\n${formatFailures(results)}`,
    );
    return 1;
  }
  console.log(`smoke:web ok — ${results.map((row) => row.name).join(", ")}`);
  return 0;
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]).endsWith("smoke-web.mjs");
if (invokedDirectly) {
  const root = path.resolve(path.dirname(process.argv[1]), "..");
  run(root).then(
    (code) => {
      process.exitCode = code;
    },
    (err) => {
      console.error(err instanceof Error ? err.stack : err);
      process.exitCode = 1;
    },
  );
}
