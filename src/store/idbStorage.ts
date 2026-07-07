import { openDB, type IDBPDatabase } from "idb";
import type { PersistStorage, StorageValue } from "zustand/middleware";
import {
  b64,
  decryptJson,
  deriveKeyFromPassphrase,
  encryptJson,
  generateRawKeyBytes,
  importRawKey,
  isEncryptedEnvelope,
  PBKDF2_ITERATIONS,
  randomSalt,
  type EncryptedEnvelope,
} from "./crypto";

const DB_NAME = "itr-assistant";
const STORE_NAME = "state";

/** localStorage slot holding the per-install fallback key (see threat model below). */
const RAW_KEY_SLOT = "itr-assistant.enc-key.v1";

let dbPromise: Promise<IDBPDatabase> | null = null;
function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(database) {
        database.createObjectStore(STORE_NAME);
      },
    });
  }
  return dbPromise;
}

/*
 * Encryption-at-rest key strategy and threat model (#14)
 * ------------------------------------------------------
 * This is a keyless, fully-offline, client-only app: there is no server to hold
 * a secret, so any at-rest encryption key must ultimately come from the device
 * or the user. We support two tiers, both feeding the same AES-256-GCM envelope:
 *
 *  1. USER PASSPHRASE (opt-in, real protection). Call `setStoragePassphrase()`
 *     with a secret the user types. The AES key is derived via PBKDF2-SHA256 and
 *     is NEVER persisted, so the plaintext return never rests on disk without the
 *     passphrase being re-entered. This is the only tier that defends against a
 *     determined local attacker. Wiring the passphrase prompt into the UI is a
 *     separate product decision and is intentionally out of this store layer's
 *     scope — the hook is ready for it.
 *
 *  2. PER-INSTALL RANDOM KEY (default, compartmentalisation only). When no
 *     passphrase is set we generate a random 256-bit key and keep it in
 *     localStorage — a *different* storage area from the IndexedDB ciphertext.
 *     This keeps plaintext PAN/DOB/income out of the IndexedDB store itself and
 *     defeats casual inspection or a backup/sync tool that captures only the
 *     IndexedDB data. It does NOT protect against an attacker who can read the
 *     whole browser profile (they get the key too) — that residual case is what
 *     tier 1 (or OS-level per-user file permissions) is for. This is honest
 *     obfuscation-plus-integrity, not a claim of confidentiality against a local
 *     attacker.
 *
 * Legacy plaintext written before this change is detected on read and returned
 * as-is, then transparently re-encrypted on the next write — existing users do
 * not crash or lose data on upgrade.
 */

let activePassphrase: string | null = null;

/**
 * Supply (or clear) the user passphrase used to encrypt the persisted return.
 * Passing `null` reverts to the per-install random-key default. The passphrase
 * is held only in memory and never written to disk.
 */
export function setStoragePassphrase(passphrase: string | null): void {
  activePassphrase = passphrase && passphrase.length > 0 ? passphrase : null;
}

// --- per-install raw key persisted in a separate storage area ----------------

function localStore(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    // Access to localStorage can throw (e.g. blocked cookies).
    return null;
  }
}

/** In-memory fallback when localStorage is unavailable (SSR / tests). */
let memoryRawKey: string | null = null;

function loadRawKeyBytes(): Uint8Array | null {
  const ls = localStore();
  const stored = ls ? ls.getItem(RAW_KEY_SLOT) : memoryRawKey;
  return stored ? b64.decode(stored) : null;
}

function getOrCreateRawKeyBytes(): Uint8Array {
  const existing = loadRawKeyBytes();
  if (existing) return existing;
  const fresh = generateRawKeyBytes();
  const encoded = b64.encode(fresh);
  const ls = localStore();
  if (ls) ls.setItem(RAW_KEY_SLOT, encoded);
  else memoryRawKey = encoded;
  return fresh;
}

// --- encrypt / decrypt orchestration -----------------------------------------

async function encrypt(value: unknown): Promise<EncryptedEnvelope> {
  if (activePassphrase) {
    const salt = randomSalt();
    const key = await deriveKeyFromPassphrase(activePassphrase, salt, PBKDF2_ITERATIONS);
    return encryptJson(value, key, { kdf: "pbkdf2", salt, iterations: PBKDF2_ITERATIONS });
  }
  const key = await importRawKey(getOrCreateRawKeyBytes());
  return encryptJson(value, key, { kdf: "raw" });
}

async function decrypt(env: EncryptedEnvelope): Promise<unknown> {
  if (env.kdf === "pbkdf2") {
    if (!activePassphrase) {
      throw new Error(
        "Persisted data is passphrase-encrypted; call setStoragePassphrase() before loading.",
      );
    }
    const salt = b64.decode(env.salt ?? "");
    const key = await deriveKeyFromPassphrase(
      activePassphrase,
      salt,
      env.iterations ?? PBKDF2_ITERATIONS,
    );
    return decryptJson(env, key);
  }
  const bytes = loadRawKeyBytes();
  if (!bytes) {
    throw new Error("Encryption key missing; cannot decrypt persisted data.");
  }
  return decryptJson(env, await importRawKey(bytes));
}

/**
 * A zustand persist storage backed by IndexedDB so the taxpayer's data stays on
 * device and survives reloads. All data is local — nothing leaves the browser —
 * and the persisted blob is encrypted at rest (AES-256-GCM). See the threat
 * model note above for the key strategy and its limits.
 */
export function createIdbStorage<T>(): PersistStorage<T> {
  return {
    async getItem(name) {
      const stored = await (await db()).get(STORE_NAME, name);
      if (stored == null) return null;
      if (isEncryptedEnvelope(stored)) {
        return (await decrypt(stored)) as StorageValue<T>;
      }
      // Legacy plaintext (written before encryption-at-rest): return as-is; it
      // will be re-encrypted on the next write.
      return stored as StorageValue<T>;
    },
    async setItem(name, value) {
      const envelope = await encrypt(value);
      await (await db()).put(STORE_NAME, envelope, name);
    },
    async removeItem(name) {
      await (await db()).delete(STORE_NAME, name);
    },
  };
}
