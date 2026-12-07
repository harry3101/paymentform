import { assertOrderAccess, notFoundResponse } from "@/lib/order-access";
import {
  ensurePaidParticipantId,
  getPaymentByOrderId,
  getPaymentByRazorpayOrderId,
} from "@/lib/payment-store";
import { apiError, apiOk, newRequestId } from "@/lib/security/errors";
import { securityLog } from "@/lib/security/redact";
import { z } from "zod";

export const runtime = "nodejs";

const statusSchema = z
  .object({
    pendingRef: z.string().trim().min(8).max(80).optional(),
    orderId: z.string().trim().min(8).max(80).optional(),
    razorpayOrderId: z.string().trim().min(8).max(64).optional(),
    pendingToken: z.string().trim().min(16).max(200).optional(),
    accessToken: z.string().trim().min(16).max(200).optional(),
  })
  .strict()
  .refine((v) => Boolean(v.pendingRef || v.orderId || v.razorpayOrderId), {
    message: "orderId is required",
  });

/**
 * POST /api/payment/status
 * Tokens/order ids in JSON body only — never query strings (no PII/token in URLs).
 * Read-only — does NOT mark paid.
 */
export async function POST(request: Request) {
  const requestId = newRequestId();

  if (request.headers.get("content-type")?.includes("application/json") !== true) {
    return apiError(415, "INVALID_REQUEST", "Unsupported content type", {
      requestId,
    });
  }

  try {
    const raw = await request.json().catch(() => null);
    const parsed = statusSchema.safeParse(raw);
    if (!parsed.success) {
      return apiError(400, "INVALID_REQUEST", "Please check your input", {
        requestId,
      });
    }

    const body = parsed.data;
    const orderId = (body.pendingRef || body.orderId || "").trim();
    const razorpayOrderId = (body.razorpayOrderId || "").trim();
    const accessToken = (
      body.pendingToken ||
      body.accessToken ||
      request.headers.get("x-order-access-token") ||
      ""
    ).trim();

    if (!accessToken) {
      return notFoundResponse() as unknown as Response;
    }

    const local =
      (orderId ? await getPaymentByOrderId(orderId) : null) ||
      (razorpayOrderId
        ? await getPaymentByRazorpayOrderId(razorpayOrderId)
        : null);

    if (!local || !assertOrderAccess(local, accessToken)) {
      return notFoundResponse() as unknown as Response;
    }

    if (local.status === "paid" && !local.participantId) {
      local = (await ensurePaidParticipantId(local.orderId)) || local;
    }

    return apiOk(
      {
        orderId: local.orderId,
        status: local.status,
        paid: local.status === "paid",
        participantId:
          local.status === "paid" ? local.participantId : null,
      },
      200,
      requestId
    );
  } catch (err) {
    securityLog("error", "STATUS_FAIL", {
      requestId,
      err: err instanceof Error ? err.message : "unknown",
    });
    return apiError(500, "SERVER_ERROR", "Something went wrong", { requestId });
  }
}

/** Tokens must not appear in URL query strings. */
export async function GET() {
  return apiError(
    405,
    "INVALID_REQUEST",
    "Use POST with a JSON body",
    { requestId: newRequestId() }
  );
}
