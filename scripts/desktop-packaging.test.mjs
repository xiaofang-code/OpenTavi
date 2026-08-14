import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  ASAR_UNPACK,
  builderYaml,
  ELECTRON_VERSION,
  FILES_EXCLUDE,
  macSignBinaries,
  shouldStayUnpacked,
} from "./desktop-packaging.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

test("Pi native paths stay unpacked; Electron shell files may be asar", () => {
  assert.equal(
    shouldStayUnpacked("node_modules/@earendil-works/pi-tui/native/win32.node"),
    true,
  );
  assert.equal(
    shouldStayUnpacked("node_modules/sharp/build/Release/sharp.node"),
    true,
  );
  assert.equal(shouldStayUnpacked("dist/main.js"), false);
  assert.equal(
    shouldStayUnpacked("node_modules/@earendil-works/pi-ai/dist/index.js"),
    false,
  );
  assert.equal(
    shouldStayUnpacked(
      "node_modules/@earendil-works/pi-coding-agent/index.js",
      {
        hostExtraResources: true,
      },
    ),
    true,
  );
});

test("builder yaml pins electron, unpacks natives, drops workspace links", () => {
  const yaml = builderYaml();
  assert.match(yaml, new RegExp(`electronVersion: "${ELECTRON_VERSION}"`));
  assert.match(yaml, /npmRebuild: false/);
  assert.match(yaml, /extraResources\/host/);
  for (const glob of ASAR_UNPACK)
    assert.match(yaml, new RegExp(glob.replaceAll("*", "\\*")));
  for (const glob of FILES_EXCLUDE) {
    assert.ok(yaml.includes(`"!${glob}"`), glob);
  }
});

test("builder yaml publishes to GitHub Releases and lists F1 natives for codesign", () => {
  const yaml = builderYaml();
  assert.match(yaml, /provider: github/);
  assert.match(yaml, /owner: xiaofang-code/);
  assert.match(yaml, /repo: OpenTavi/);
  assert.match(yaml, /target: nsis/);
  assert.match(yaml, /entitlements: resources\/entitlements.mac.plist/);
  for (const p of macSignBinaries()) {
    assert.ok(yaml.includes(`- ${p}`), p);
  }
});

test("mac sign binaries cover every F1 asarUnpack package prefix", () => {
  const bins = macSignBinaries();
  assert.deepEqual(bins, [
    "host/node_modules/@earendil-works",
    "host/node_modules/@img",
    "host/node_modules/@napi-rs",
    "host/node_modules/@silvia-odwyer",
    "host/node_modules/sharp",
  ]);
});

test("mac entitlements are Electron + host only — no Proma mic/calendar", () => {
  const plist = readFileSync(
    join(root, "apps/desktop/resources/entitlements.mac.plist"),
    "utf8",
  );
  assert.match(plist, /com\.apple\.security\.cs\.allow-jit/);
  assert.match(plist, /com\.apple\.security\.network\.client/);
  assert.match(plist, /com\.apple\.security\.network\.server/);
  assert.match(plist, /com\.apple\.security\.files\.user-selected\.read-write/);
  assert.doesNotMatch(plist, /audio-input/);
  assert.doesNotMatch(plist, /calendars/);
  assert.doesNotMatch(plist, /reminders/);
});

test("checked-in electron-builder.yml matches the generator", () => {
  const onDisk = readFileSync(
    join(root, "apps/desktop/electron-builder.yml"),
    "utf8",
  );
  assert.equal(onDisk.replaceAll("\r\n", "\n"), builderYaml());
});

test("release.yml is a tag-triggered 3-job Proma matrix with optional Apple secrets", () => {
  const yml = readFileSync(join(root, ".github/workflows/release.yml"), "utf8");
  assert.match(yml, /tags:\s*\n\s+-\s+"v\*"/);
  assert.match(yml, /runs-on: macos-latest/);
  assert.match(yml, /runs-on: macos-15-intel/);
  assert.match(yml, /runs-on: windows-latest/);
  assert.match(yml, /release-mac\.sh arm64/);
  assert.match(yml, /release-mac\.sh x64/);
  assert.match(yml, /--win --x64 --publish always/);
  assert.match(yml, /fetch-depth: 0/);
  assert.match(yml, /GH_TOKEN:/);
  assert.match(yml, /MAC_CERTS:/);
  assert.match(yml, /APPLE_ID:/);
  assert.match(yml, /APPLE_APP_SPECIFIC_PASSWORD:/);
  assert.match(yml, /APPLE_TEAM_ID:/);
});

test("release-mac.sh stays unsigned when MAC_CERTS is empty", () => {
  const sh = readFileSync(join(root, "scripts/release-mac.sh"), "utf8");
  assert.match(sh, /identity=null/);
  assert.match(sh, /MAC_CERTS/);
  assert.match(sh, /create-keychain/);
});
