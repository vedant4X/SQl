import crypto from "node:crypto";
import { env } from "@/server/env";

const SALT = Buffer.from("quro-playground-sandbox-v1", "utf8");
const INFO = Buffer.from("aes-256-gcm-credentials", "utf8");
const AUTH_TAG_BYTES = 16;

function deriveKey(): Buffer {
  return Buffer.from(crypto.hkdfSync("sha256", env.SESSION_SECRET, SALT, INFO, 32));
}

/**
 * Encrypts per-sandbox database credentials with AES-256-GCM before storing in quro_app.playgrounds.
 */
export function encryptSandboxSecret(plaintext: string): string {
  const key = deriveKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts per-sandbox database credentials stored in quro_app.playgrounds.
 */
export function decryptSandboxSecret(encoded: string): string {
  const parts = encoded.split(":");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted sandbox credential.");
  }
  const [ivHex, tagHex, ciphertextHex] = parts;
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const ciphertext = Buffer.from(ciphertextHex, "hex");

  const key = deriveKey();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv, {
    authTagLength: AUTH_TAG_BYTES,
  });
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString("utf8");
}
