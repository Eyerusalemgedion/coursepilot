import "server-only";
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";
import { env } from "./env";

// Encryption for per-user secrets such as a Moodle calendar link, which
// contains the student's personal Moodle token (ADR-023). AES-256-GCM: the
// auth tag means a changed or corrupted value fails to decrypt instead of
// silently turning into garbage.
//
// Key: INTEGRATIONS_ENCRYPTION_KEY if set, otherwise derived from
// BETTER_AUTH_SECRET with HKDF so a fresh install works without one more
// setting. Changing the key (or that secret) makes stored links unreadable:
// students then have to add them again, which Settings explains.

const VERSION = "v1";

function key(): Buffer {
  const e = env();
  if (e.INTEGRATIONS_ENCRYPTION_KEY) return Buffer.from(e.INTEGRATIONS_ENCRYPTION_KEY, "base64");
  return Buffer.from(hkdfSync("sha256", e.BETTER_AUTH_SECRET, "coursepilot", "integrations-encryption-v1", 32));
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

/** The plain text, or null if the value was changed or the key is different. */
export function decryptSecret(stored: string): string | null {
  const [version, iv, tag, data] = stored.split(":");
  if (version !== VERSION || !iv || !tag || data === undefined) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** A keyed hash, to find duplicates without storing the secret in plain text. */
export function hashSecret(plain: string): string {
  return createHash("sha256").update(key()).update(plain).digest("hex");
}
