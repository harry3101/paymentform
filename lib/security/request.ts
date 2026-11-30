/** Reject oversized JSON bodies early (bytes of raw text). */
export const MAX_JSON_BODY_BYTES = 32_768; // 32 KiB

export async function readJsonBody(
  request: Request,
  maxBytes = MAX_JSON_BODY_BYTES
): Promise<{ ok: true; value: unknown } | { ok: false; reason: "too_large" | "invalid" }> {
  const cl = request.headers.get("content-length");
  if (cl && Number(cl) > maxBytes) {
    return { ok: false, reason: "too_large" };
  }
  const text = await request.text();
  if (text.length > maxBytes) {
    return { ok: false, reason: "too_large" };
  }
  if (!text.trim()) return { ok: false, reason: "invalid" };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}
