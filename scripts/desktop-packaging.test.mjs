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

test("builder yaml publishes unsigned to GitHub Releases (F3)", () => {
  const yaml = builderYaml();
  assert.match(yaml, /identity: null/);
  assert.match(yaml, /provider: github/);
  assert.match(yaml, /owner: xiaofang-code/);
  assert.match(yaml, /repo: OpenTavi/);
  assert.match(yaml, /target: nsis/);
});

test("checked-in electron-builder.yml matches the generator", () => {
  const onDisk = readFileSync(
    join(root, "apps/desktop/electron-builder.yml"),
    "utf8",
  );
  assert.equal(onDisk.replaceAll("\r\n", "\n"), builderYaml());
});

test("release.yml is a tag-triggered 3-job Proma matrix, unsigned first period", () => {
  const yml = readFileSync(join(root, ".github/workflows/release.yml"), "utf8");
  assert.match(yml, /tags:\s*\n\s+-\s+"v\*"/);
  assert.match(yml, /runs-on: macos-latest/);
  assert.match(yml, /runs-on: macos-15-intel/);
  assert.match(yml, /runs-on: windows-latest/);
  assert.match(yml, /--mac --arm64 --publish always/);
  assert.match(yml, /--mac --x64 --publish always/);
  assert.match(yml, /--win --x64 --publish always/);
  assert.match(yml, /CSC_IDENTITY_AUTO_DISCOVERY: "false"/);
  assert.match(yml, /fetch-depth: 0/);
  assert.match(yml, /GH_TOKEN:/);
  // Signing stays F4. This skeleton must not require Apple secrets to run.
  assert.doesNotMatch(yml, /MAC_CERTS/);
  assert.doesNotMatch(yml, /APPLE_ID/);
});
