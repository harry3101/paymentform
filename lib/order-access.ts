import crypto from "crypto";
import type { PaymentOrder } from "./payment-store";
import { isExpired, isPendingStatus } from "./payment-store";

/**
 * Object-level access for anonymous checkout orders.
 * Pending tokens only authorize verify/status. Paid tokens authorize submit.
 */

function accessSecret(): string {
  return (
    process.env.ORDER_ACCESS_SECRET?.trim() ||
    process.env.RAZORPAY_KEY_SECRET?.trim() ||
    process.env.ADMIN_SECRET?.trim() ||
    ""
  );
}

export function createOrderAccessToken(orderId: string): string {
  const secret = accessSecret();
  if (!secret) {
    throw new Error("ORDER_ACCESS_SECRET (or RAZORPAY_KEY_SECRET) is required");
  }
  return crypto.createHmac("sha256", secret).update(orderId).digest("hex");
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  try {
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Returns true only if presented token is a valid HMAC for this orderId.
 */
export function assertOrderAccess(
  order: Pick<PaymentOrder, "orderId" | "accessToken" | "status" | "expiresAt">,
  presentedToken: string | null | undefined,
  options?: { requirePaid?: boolean }
): boolean {
  const token = (presentedToken || "").trim();
  if (!token || !order.orderId) return false;

  if (isExpired(order as PaymentOrder)) return false;

  let expected: string;
  try {
    expected = createOrderAccessToken(order.orderId);
  } catch {
    return false;
  }
  if (token.length !== expected.length) return false;
  if (!timingSafeEqualString(token, expected)) return false;
  if (order.accessToken && order.accessToken !== expected) return false;

  if (options?.requirePaid) {
    if (order.status !== "paid") return false;
  }

  return true;
}

/** Pending unpaid registrations cannot use paid-only routes. */
export function assertPaidAccess(
  order: PaymentOrder,
  presentedToken: string | null | undefined
): boolean {
  return assertOrderAccess(order, presentedToken, { requirePaid: true });
}

export function assertPendingAccess(
  order: PaymentOrder,
  presentedToken: string | null | undefined
): boolean {
  if (!isPendingStatus(order.status) && order.status !== "paid") return false;
  return assertOrderAccess(order, presentedToken);
}

/** Uniform 404 — never reveal whether the ID exists. */
export function notFoundResponse(): Response {
  return Response.json(
    { ok: false, error: "NOT_FOUND", message: "Not found" },
    { status: 404 }
  );
}
