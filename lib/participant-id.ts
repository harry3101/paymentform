import { randomBytes } from "crypto";

/** Unambiguous alphabet (no 0/O/1/I). */
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * Unique participant id: 8 or 9 characters.
 */
export function generateParticipantId(length?: 8 | 9): string {
  const len = length ?? (randomBytes(1)[0] % 2 === 0 ? 8 : 9);
  const bytes = randomBytes(len);
  let id = "";
  for (let i = 0; i < len; i++) {
    id += ALPHABET[bytes[i]! % ALPHABET.length];
  }
  return id;
}
