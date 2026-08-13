import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type {
  Credential,
  CredentialInfo,
  CredentialStore,
} from "@earendil-works/pi-ai";

const IV_LEN = 12;

export interface OpenTaviSettings {
  version: 1;
  defaultModel?: string;
}

export function defaultHomeDir(): string {
  return join(homedir(), ".opentavi");
}

export function readSettings(homeDir = defaultHomeDir()): OpenTaviSettings {
  const path = join(homeDir, "settings.json");
  if (!existsSync(path)) return { version: 1 };
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as OpenTaviSettings;
    return { version: 1, defaultModel: parsed.defaultModel };
  } catch {
    return { version: 1 };
  }
}

export function writeSettings(
  settings: OpenTaviSettings,
  homeDir = defaultHomeDir(),
): void {
  mkdirSync(homeDir, { recursive: true });
  const path = join(homeDir, "settings.json");
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(
    tmp,
    `${JSON.stringify({ ...settings, version: 1 }, null, 2)}\n`,
  );
  renameSync(tmp, path);
}

function loadOrCreateKey(homeDir: string): Buffer {
  mkdirSync(homeDir, { recursive: true });
  const path = join(homeDir, "credentials.key");
  if (existsSync(path)) return readFileSync(path);
  const key = randomBytes(32);
  writeFileSync(path, key, { mode: 0o600 });
  return key;
}

function readVault(homeDir: string): Record<string, Credential> {
  const path = join(homeDir, "credentials.json");
  if (!existsSync(path)) return {};
  const raw = JSON.parse(readFileSync(path, "utf8")) as {
    iv?: string;
    tag?: string;
    enc?: string;
  };
  if (!raw.iv || !raw.tag || !raw.enc) return {};
  const key = loadOrCreateKey(homeDir);
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(raw.iv, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(raw.tag, "base64url"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(raw.enc, "base64url")),
    decipher.final(),
  ]);
  return JSON.parse(plain.toString("utf8")) as Record<string, Credential>;
}

function writeVault(homeDir: string, data: Record<string, Credential>): void {
  const key = loadOrCreateKey(homeDir);
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(data), "utf8")),
    cipher.final(),
  ]);
  const path = join(homeDir, "credentials.json");
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(
    tmp,
    `${JSON.stringify({
      v: 1,
      iv: iv.toString("base64url"),
      tag: cipher.getAuthTag().toString("base64url"),
      enc: enc.toString("base64url"),
    })}\n`,
    { mode: 0o600 },
  );
  renameSync(tmp, path);
}

/** File-backed pi-ai CredentialStore. Secrets stay in ~/.opentavi, not process env. */
export function createFileCredentialStore(
  homeDir = defaultHomeDir(),
): CredentialStore {
  const chains = new Map<string, Promise<unknown>>();

  function enqueue<T>(providerId: string, work: () => Promise<T>): Promise<T> {
    const previous = chains.get(providerId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(work);
    chains.set(providerId, next);
    return next;
  }

  return {
    async read(providerId) {
      return readVault(homeDir)[providerId];
    },
    async list() {
      return Object.entries(readVault(homeDir)).map(
        ([providerId, credential]) =>
          ({ providerId, type: credential.type }) satisfies CredentialInfo,
      );
    },
    modify(providerId, fn) {
      return enqueue(providerId, async () => {
        const vault = readVault(homeDir);
        const updated = await fn(vault[providerId]);
        if (updated === undefined) return vault[providerId];
        vault[providerId] = updated;
        writeVault(homeDir, vault);
        return updated;
      });
    },
    async delete(providerId) {
      await enqueue(providerId, async () => {
        const vault = readVault(homeDir);
        delete vault[providerId];
        writeVault(homeDir, vault);
      });
    },
  };
}

export async function saveProviderApiKey(
  store: CredentialStore,
  providerId: string,
  apiKey: string,
): Promise<void> {
  await store.modify(providerId, async () => ({
    type: "api_key",
    key: apiKey,
  }));
}
