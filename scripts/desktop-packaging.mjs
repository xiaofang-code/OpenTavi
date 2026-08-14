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

# Unsigned until F4 (Apple account). identity: null stops builder hunting for a cert.
mac:
  category: public.app-category.developer-tools
  hardenedRuntime: true
  gatekeeperAssess: false
  identity: null
  target:
    - dmg
    - zip

publish:
  provider: github
  owner: xiaofang-code
  repo: OpenTavi
`;
}
