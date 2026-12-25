import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt } from "crypto";

const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*-_";

function getEncryptionKey(): Buffer {
  const secret = (
    process.env.CREDENTIAL_ENCRYPTION_KEY ||
    process.env.ADMIN_SECRET ||
    ""
  ).trim();
  if (!secret) {
    throw new Error(
      "CREDENTIAL_ENCRYPTION_KEY or ADMIN_SECRET is required to encrypt participant credentials"
    );
  }
  return createHash("sha256").update(`soc-arena-cred-v1:${secret}`).digest();
}

/** Encrypts a plaintext credential using AES-256-GCM. */
export function encryptCredential(plaintext: string): string {
  const value = String(plaintext ?? "");
  if (!value) throw new Error("Password cannot be empty");
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

/** Decrypts a credential previously encrypted with encryptCredential. */
export function decryptCredential(payload: string): string {
  const parts = String(payload || "").split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted credential format");
  }
  const key = getEncryptionKey();
  const iv = Buffer.from(parts[1]!, "base64");
  const tag = Buffer.from(parts[2]!, "base64");
  const ciphertext = Buffer.from(parts[3]!, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}

function pickChar(alphabet: string): string {
  return alphabet[randomInt(0, alphabet.length)]!;
}

/** Generates a cryptographically strong, easy-to-read password. */
export function generateStrongPassword(options?: {
  length?: number;
  includeSymbols?: boolean;
}): string {
  const rawLen = Number(options?.length ?? 12);
  const length = Number.isFinite(rawLen)
    ? Math.min(32, Math.max(8, Math.round(rawLen)))
    : 12;
  const includeSymbols = options?.includeSymbols !== false;

  const groups = includeSymbols
    ? [LOWER, UPPER, DIGITS, SYMBOLS]
    : [LOWER, UPPER, DIGITS];
  const all = groups.join("");

  const chars: string[] = groups.map((g) => pickChar(g));
  while (chars.length < length) {
    chars.push(pickChar(all));
  }

  // Fisher-Yates shuffle using crypto.randomInt
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(0, i + 1);
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }

  return chars.join("");
}
