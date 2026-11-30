/** Mask sensitive values for logs — keep last 2–4 chars only. */
export function redact(value: unknown, keep = 4): string {
  if (value == null) return "";
  const s = String(value);
  if (s.length <= keep) return "***";
  return `${"*".repeat(Math.min(12, s.length - keep))}${s.slice(-keep)}`;
}

export function redactEmail(email: string): string {
  const s = String(email || "");
  const at = s.indexOf("@");
  if (at < 1) return redact(s, 2);
  return `${s[0]}***${s.slice(at)}`;
}

export function redactPhone(phone: string): string {
  return redact(String(phone || "").replace(/\D/g, ""), 4);
}

/** Deep-redact common PII keys in objects before logging. */
export function redactForLog(input: unknown): unknown {
  if (input == null) return input;
  if (Array.isArray(input)) return input.map(redactForLog);
  if (typeof input !== "object") return input;

  const SENSITIVE =
    /email|phone|token|secret|password|signature|paymentid|accessToken|pendingToken|authorization/i;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (SENSITIVE.test(k)) {
      if (/email/i.test(k)) out[k] = redactEmail(String(v ?? ""));
      else if (/phone|contact/i.test(k)) out[k] = redactPhone(String(v ?? ""));
      else out[k] = redact(v);
    } else if (v && typeof v === "object") {
      out[k] = redactForLog(v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function securityLog(
  level: "info" | "warn" | "error" | "alert",
  event: string,
  meta?: Record<string, unknown>
): void {
  const line = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? (redactForLog(meta) as object) : {}),
  };
  const msg = JSON.stringify(line);
  if (level === "error" || level === "alert") console.error(msg);
  else if (level === "warn") console.warn(msg);
  else console.log(msg);
}
