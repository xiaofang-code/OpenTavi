/**
 * Electron-builder file lists for OpenTavi.
 * Layout adapted from Proma `apps/electron/electron-builder.yml` (AGPL-3.0).
 * Process model is ours (ADR-005): Pi runs in a Node child, not Electron main.
 */
export const ELECTRON_VERSION = "37.2.6";

/** Native bits that break if they stay inside asar. Belt-and-suspenders. */
export const ASAR_UNPACK = [
  "node_modules/@earendil-works/pi-tui/native/**",
  "node_modules/@earendil-works/**/*.node",
  "node_modules/@napi-rs/**",
  "node_modules/@silvia-odwyer/**",
  "node_modules/sharp/**",
  "node_modules/@img/**",
];

/**
 * extraResources dest dirs that must be codesigned (F4).
 * Pi natives live in host/, not in the Electron asar (ADR-005 / F1).
 */
export function macSignBinaries(unpack = ASAR_UNPACK) {
  const dirs = new Set();
  for (const g of unpack) {
    const n = g.replace(/\/\*\*.*$/, "").replace(/\/\*$/, "");
    dirs.add(`host/${n.split("/").slice(0, 2).join("/")}`);
  }
  return [...dirs].sort();
}

/** Must not ride along in the Electron asar. */
export const FILES_EXCLUDE = [
  "node_modules/@opentavi/**",
  "node_modules/electron/**",
  "node_modules/electron-builder/**",
  "node_modules/@electron/**",
  "node_modules/@electron-builder/**",
  "node_modules/esbuild/**",
  "node_modules/@esbuild/**",
  "node_modules/@earendil-works/*/examples/**",
  "node_modules/@earendil-works/*/docs/**",
  "node_modules/@earendil-works/**/*.map",
];

/**
 * @param {string} rel posix or win path under the packaged app
 * @param {{ hostExtraResources?: boolean }} [opts]
 */
export function shouldStayUnpacked(rel, opts = {}) {
  if (opts.hostExtraResources) return true;
  const n = rel.replaceAll("\\", "/");
  if (n.includes("/native/")) return true;
  if (n.endsWith(".node")) return true;
  if (n.includes("@napi-rs/")) return true;
  if (n.includes("@silvia-odwyer/")) return true;
  if (n.includes("/sharp/")) return true;
  if (n.includes("/@img/")) return true;
  return false;
}

export function builderYaml() {
  const unpack = ASAR_UNPACK.map((g) => `  - ${g}`).join("\n");
  const exclude = FILES_EXCLUDE.map((g) => `  - "!${g}"`).join("\n");
  const binaries = macSignBinaries()
    .map((p) => `    - ${p}`)
    .join("\n");
  return `# OpenTavi desktop package.
# File-list ideas adapted from Proma apps/electron/electron-builder.yml (AGPL-3.0).
# Pi does NOT run in this asar. Electron main spawns the #70 host child;
# that child loads extraResources/host (unpacked). See docs/notes/packaging.md.

appId: com.opentavi.app
productName: OpenTavi
electronVersion: "${ELECTRON_VERSION}"

directories:
  output: out
  buildResources: resources

asar: true
asarUnpack:
${unpack}

npmRebuild: false

files:
  - dist/**/*
  - src/main.mjs
  - package.json
${exclude}

extraResources:
  - from: extraResources/host
    to: host
    filter:
      - "**/*"

win:
  icon: resources/icon.ico
  target:
    - target: nsis
      arch:
        - x64

nsis:
  oneClick: false
  allowToChangeInstallationDirectory: true

# Signing: CI passes --config.mac.identity=null when MAC_CERTS is empty (F3).
# Fill the five Apple secrets and the same workflow signs + notarizes (F4).
mac:
  category: public.app-category.developer-tools
  hardenedRuntime: true
  gatekeeperAssess: false
  entitlements: resources/entitlements.mac.plist
  entitlementsInherit: resources/entitlements.mac.plist
  binaries:
${binaries}
  target:
    - dmg
    - zip

publish:
  provider: github
  owner: xiaofang-code
  repo: OpenTavi
`;
}
