import { describe, expect, it } from "vitest";
import {
  decryptJson,
  deriveKeyFromPassphrase,
  encryptJson,
  generateRawKeyBytes,
  importRawKey,
  isEncryptedEnvelope,
  PBKDF2_ITERATIONS,
  randomSalt,
} from "./crypto";

// A representative persisted blob: the sensitive bits of a TaxReturn (PAN, DOB,
// income) plus the StorageValue wrapper zustand actually writes. Kept as a plain
// object so this test stays decoupled from the model layer.
const sampleStorageValue = {
  state: {
    ret: {
      assessmentYear: "2026-27",
      pan: "ABCDE1234F",
      dateOfBirth: "1985-06-15",
      residentialStatus: "resident",
      salary: { gross: 1_850_000, standardDeduction: 75_000 },
      capitalGains: { equity112A: 220_000 },
      deductions: { s80C: 150_000 },
    },
    flow: { hasSalary: true, hasInvestments: true },
    step: 3,
  },
  version: 0,
};

describe("crypto: passphrase (PBKDF2 + AES-GCM) round trip", () => {
  it("encrypts then decrypts back to the identical value", async () => {
    const salt = randomSalt();
    const key = await deriveKeyFromPassphrase("correct horse battery staple", salt);
    const env = await encryptJson(sampleStorageValue, key, {
      kdf: "pbkdf2",
      salt,
      iterations: PBKDF2_ITERATIONS,
    });

    expect(isEncryptedEnvelope(env)).toBe(true);
    expect(env.kdf).toBe("pbkdf2");
    // Ciphertext must not leak the plaintext (no PAN in the stored blob).
    expect(JSON.stringify(env)).not.toContain("ABCDE1234F");

    const back = await decryptJson(env, key);
    expect(back).toEqual(sampleStorageValue);
  });

  it("fails to decrypt with the wrong passphrase", async () => {
    const salt = randomSalt();
    const key = await deriveKeyFromPassphrase("right-pass", salt);
    const env = await encryptJson(sampleStorageValue, key, {
      kdf: "pbkdf2",
      salt,
      iterations: PBKDF2_ITERATIONS,
    });

    const wrongKey = await deriveKeyFromPassphrase("wrong-pass", salt);
    await expect(decryptJson(env, wrongKey)).rejects.toBeDefined();
  });

  it("uses a fresh IV each time so identical plaintext yields different ciphertext", async () => {
    const salt = randomSalt();
    const key = await deriveKeyFromPassphrase("same-pass", salt);
    const a = await encryptJson(sampleStorageValue, key, {
      kdf: "pbkdf2",
      salt,
      iterations: PBKDF2_ITERATIONS,
    });
    const b = await encryptJson(sampleStorageValue, key, {
      kdf: "pbkdf2",
      salt,
      iterations: PBKDF2_ITERATIONS,
    });
    expect(a.iv).not.toEqual(b.iv);
    expect(a.ct).not.toEqual(b.ct);
  });

  it("detects tampering via the GCM auth tag", async () => {
    const salt = randomSalt();
    const key = await deriveKeyFromPassphrase("pass", salt);
    const env = await encryptJson(sampleStorageValue, key, {
      kdf: "pbkdf2",
      salt,
      iterations: PBKDF2_ITERATIONS,
    });
    // Flip one base64 char in the ciphertext without changing its length.
    const chars = env.ct.split("");
    chars[0] = chars[0] === "A" ? "B" : "A";
    const flipped = { ...env, ct: chars.join("") };
    await expect(decryptJson(flipped, key)).rejects.toBeDefined();
  });
});

describe("crypto: raw-key (per-install fallback) round trip", () => {
  it("encrypts then decrypts back to the identical value", async () => {
    const keyBytes = generateRawKeyBytes();
    expect(keyBytes).toHaveLength(32);
    const key = await importRawKey(keyBytes);

    const env = await encryptJson(sampleStorageValue, key, { kdf: "raw" });
    expect(env.kdf).toBe("raw");
    expect(env.salt).toBeUndefined();

    const back = await decryptJson(env, await importRawKey(keyBytes));
    expect(back).toEqual(sampleStorageValue);
  });

  it("fails to decrypt with a different raw key", async () => {
    const env = await encryptJson(sampleStorageValue, await importRawKey(generateRawKeyBytes()), {
      kdf: "raw",
    });
    await expect(
      decryptJson(env, await importRawKey(generateRawKeyBytes())),
    ).rejects.toBeDefined();
  });
});

describe("crypto: isEncryptedEnvelope", () => {
  it("rejects legacy plaintext StorageValue objects", () => {
    expect(isEncryptedEnvelope(sampleStorageValue)).toBe(false);
    expect(isEncryptedEnvelope(null)).toBe(false);
    expect(isEncryptedEnvelope("string")).toBe(false);
    expect(isEncryptedEnvelope({ __enc: "aes-gcm" })).toBe(false); // missing iv/ct
  });

  it("accepts a real envelope", async () => {
    const env = await encryptJson({ a: 1 }, await importRawKey(generateRawKeyBytes()), {
      kdf: "raw",
    });
    expect(isEncryptedEnvelope(env)).toBe(true);
  });
});
