import { cleanupExpiredPending } from "@/lib/payment-store";
import { apiError, apiOk, newRequestId } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/redact";
import { timingSafeEqualString } from "@/lib/order-access";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Vercel Cron: expire pending_payment rows past expiresAt.
 * Protect with CRON_SECRET bearer / header.
 */
export async function GET(request: Request) {
  const requestId = newRequestId();
  const secret = process.env.CRON_SECRET?.trim() || "";
  const auth = request.headers.get("authorization") || "";
  const header = request.headers.get("x-cron-secret") || "";
  const presented = auth.startsWith("Bearer ")
    ? auth.slice(7).trim()
    : header.trim();

  if (!secret || !presented || !timingSafeEqualString(presented, secret)) {
    return apiError(401, "UNAUTHORIZED", "Unauthorized", { requestId });
  }

  try {
    const n = await cleanupExpiredPending();
    securityLog("info", "CRON_CLEANUP_PENDING", { requestId, modified: n });
    return apiOk({ modified: n }, 200, requestId);
  } catch (err) {
    securityLog("error", "CRON_CLEANUP_FAIL", {
      requestId,
      err: err instanceof Error ? err.message : "unknown",
    });
    return apiError(500, "SERVER_ERROR", "Something went wrong", { requestId });
  }
}
