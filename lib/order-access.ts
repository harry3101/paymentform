import crypto from "crypto";
import type { PaymentOrder } from "./payment-store";

/**
 * Object-level access for anonymous checkout orders.
 * There is no end-user session DB — ownership is proven by an
 * HMAC access token issued only at order creation time.
 *
 * Pattern equivalent to assertOwned(doc, userId):
 *   assertOrderAccess(order, accessToken)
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
 * Recomputes expected token (does not trust a client-writable store field alone).
 */
export function assertOrderAccess(
  order: Pick<PaymentOrder, "orderId" | "accessToken">,
  presentedToken: string | null | undefined
): boolean {
  const token = (presentedToken || "").trim();
  if (!token || !order.orderId) return false;
  let expected: string;
  try {
    expected = createOrderAccessToken(order.orderId);
  } catch {
    return false;
  }
  if (token.length !== expected.length) return false;
  if (!timingSafeEqualString(token, expected)) return false;
  // If store has a token and it disagrees with recomputed, treat as invalid
  if (order.accessToken && order.accessToken !== expected) return false;
  return true;
}

/** Uniform 404 — never reveal whether the ID exists. */
export function notFoundResponse(): Response {
  return Response.json({ ok: false, error: "Not found" }, { status: 404 });
}
