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

test("checked-in electron-builder.yml matches the generator", () => {
  const onDisk = readFileSync(
    join(root, "apps/desktop/electron-builder.yml"),
    "utf8",
  );
  assert.equal(onDisk.replaceAll("\r\n", "\n"), builderYaml());
});
