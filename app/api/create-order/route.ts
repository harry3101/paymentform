import { apiError, newRequestId } from "@/lib/security/errors";

/**
 * Legacy endpoint — disabled.
 * Use POST /api/payment/create (pending-only, server-priced, zod-strict).
 */
export async function POST() {
  const requestId = newRequestId();
  return apiError(
    410,
    "INVALID_REQUEST",
    "This endpoint is retired. Use /api/payment/create",
    { requestId }
  );
}
