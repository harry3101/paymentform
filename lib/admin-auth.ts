import { timingSafeEqualString } from "./order-access";

export function getAdminSecret(): string {
  return process.env.ADMIN_SECRET?.trim() || "";
}

/**
 * Admin auth — header only (never query string; secrets leak via logs/Referer).
 * Rejects missing/default secrets. Constant-time compare.
 */
export function isAuthorizedAdmin(request: Request): boolean {
  const secret = getAdminSecret();
  if (!secret || secret === "changeme-admin-secret") {
    console.error(
      "[admin-auth] ADMIN_SECRET is missing or still the insecure default"
    );
    return false;
  }

  const header = request.headers.get("x-admin-secret")?.trim() || "";
  if (!header) return false;

  return timingSafeEqualString(header, secret);
}
