/**
 * Encryption-at-rest primitives for the persisted return (see #14).
 *
 * These are deliberately small, pure, framework-free helpers built on the Web
 * Crypto API (`SubtleCrypto`) so they can be unit-tested in isolation. They know
 * nothing about IndexedDB, Zustand, or the tax model — the storage layer in
 * `idbStorage.ts` wires them together and owns the key strategy.
 *
 * Scheme: AES-256-GCM for confidentiality + integrity, with the key either
 * derived from a user passphrase via PBKDF2 (SHA-256) or supplied as raw bytes.
 * The salt, IV, KDF parameters and ciphertext are stored together in a
 * self-describing {@link EncryptedEnvelope}; none of those fields is secret, so
 * bundling them with the ciphertext is safe. The *key material* (passphrase or
 * raw key bytes) is never written into the envelope.
 */

/** Marker + parameters written alongside the ciphertext. Not secret. */
export interface EncryptedEnvelope {
  /** Discriminant so we can tell an encrypted blob from legacy plaintext. */
  __enc: "aes-gcm";
  /** Envelope schema version, for forward migrations. */
  v: 1;
  /** How the AES key was obtained. */
  kdf: "pbkdf2" | "raw";
  /** PBKDF2 salt (base64). Present only when {@link kdf} is "pbkdf2". */
  salt?: string;
  /** PBKDF2 iteration count. Present only when {@link kdf} is "pbkdf2". */
  iterations?: number;
  /** AES-GCM initialisation vector (base64). Fresh per encryption. */
  iv: string;
  /** Ciphertext incl. the GCM auth tag (base64). */
  ct: string;
}

/** Default PBKDF2 work factor. OWASP-tier for SHA-256 in 2024+. */
export const PBKDF2_ITERATIONS = 310_000;

function subtle(): SubtleCrypto {
  const c = (globalThis.crypto as Crypto | undefined)?.subtle;
  if (!c) {
    throw new Error(
      "Web Crypto (crypto.subtle) is unavailable in this environment; " +
        "encryption-at-rest cannot be used.",
    );
  }
  return c;
}

function getRandomValues<T extends ArrayBufferView<ArrayBuffer>>(arr: T): T {
  const c = globalThis.crypto as Crypto | undefined;
  if (!c?.getRandomValues) {
    throw new Error("Web Crypto (crypto.getRandomValues) is unavailable.");
  }
  return c.getRandomValues(arr);
}

// --- base64 <-> bytes (works in both browser and Node test env) ---------------

function bytesToBase64(bytes: Uint8Array): string {
  // `btoa`/`atob` are available in every target browser and in modern Node.
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** True if `value` looks like an {@link EncryptedEnvelope} we wrote. */
export function isEncryptedEnvelope(value: unknown): value is EncryptedEnvelope {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { __enc?: unknown }).__enc === "aes-gcm" &&
    typeof (value as { iv?: unknown }).iv === "string" &&
    typeof (value as { ct?: unknown }).ct === "string"
  );
}

/** Cryptographically-random 256-bit key bytes, for the raw-key strategy. */
export function generateRawKeyBytes(): Uint8Array {
  return getRandomValues(new Uint8Array(32));
}

/** Import raw 256-bit key bytes as a non-derivable AES-GCM key. */
export function importRawKey(bytes: Uint8Array): Promise<CryptoKey> {
  return subtle().importKey("raw", bytes as BufferSource, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

/** Derive an AES-GCM key from a passphrase via PBKDF2 (SHA-256). */
export async function deriveKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const baseKey = await subtle().importKey(
    "raw",
    encoder.encode(passphrase) as BufferSource,
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );
  return subtle().deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** How the caller wants the key described in the resulting envelope. */
export type KdfMeta = { kdf: "raw" } | { kdf: "pbkdf2"; salt: Uint8Array; iterations: number };

/** Encrypt a JSON-serialisable value into a self-describing envelope. */
export async function encryptJson(
  value: unknown,
  key: CryptoKey,
  meta: KdfMeta,
): Promise<EncryptedEnvelope> {
  const iv = getRandomValues(new Uint8Array(12));
  const plaintext = encoder.encode(JSON.stringify(value));
  const ct = await subtle().encrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    plaintext as BufferSource,
  );
  const envelope: EncryptedEnvelope = {
    __enc: "aes-gcm",
    v: 1,
    kdf: meta.kdf,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(ct)),
  };
  if (meta.kdf === "pbkdf2") {
    envelope.salt = bytesToBase64(meta.salt);
    envelope.iterations = meta.iterations;
  }
  return envelope;
}

/**
 * Decrypt an envelope back into its value. Throws if the key is wrong or the
 * ciphertext has been tampered with (AES-GCM authentication failure).
 */
export async function decryptJson(env: EncryptedEnvelope, key: CryptoKey): Promise<unknown> {
  const iv = base64ToBytes(env.iv);
  const ct = base64ToBytes(env.ct);
  const plaintext = await subtle().decrypt(
    { name: "AES-GCM", iv: iv as BufferSource },
    key,
    ct as BufferSource,
  );
  return JSON.parse(decoder.decode(plaintext));
}

/** Fresh PBKDF2 salt (16 bytes). */
export function randomSalt(): Uint8Array {
  return getRandomValues(new Uint8Array(16));
}

/** Re-export base64 helpers for the storage layer's keystore. */
export const b64 = { encode: bytesToBase64, decode: base64ToBytes };
