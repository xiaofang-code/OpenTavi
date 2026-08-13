import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  createFileCredentialStore,
  readSettings,
  saveProviderApiKey,
  writeSettings,
} from "./settings.ts";

test("settings persist defaultModel without secrets", () => {
  const home = mkdtempSync(join(tmpdir(), "ot-settings-"));
  writeSettings({ version: 1, defaultModel: "gpt-4.1" }, home);
  assert.equal(readSettings(home).defaultModel, "gpt-4.1");
  const raw = readFileSync(join(home, "settings.json"), "utf8");
  assert.match(raw, /gpt-4.1/);
  assert.doesNotMatch(raw, /sk-/);
});

test("credential store encrypts the api key at rest", async () => {
  const home = mkdtempSync(join(tmpdir(), "ot-creds-"));
  const store = createFileCredentialStore(home);
  await saveProviderApiKey(store, "openai", "sk-test-secret-value");
  const listed = await store.list();
  assert.deepEqual(listed, [{ providerId: "openai", type: "api_key" }]);
  const read = await store.read("openai");
  assert.equal(read?.type, "api_key");
  if (read?.type === "api_key") assert.equal(read.key, "sk-test-secret-value");
  const vault = readFileSync(join(home, "credentials.json"), "utf8");
  assert.doesNotMatch(vault, /sk-test-secret-value/);
});
