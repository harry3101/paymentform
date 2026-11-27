import {
  assertOrderAccess,
  createOrderAccessToken,
  notFoundResponse,
} from "./order-access";
import {
  getPaymentByOrderId,
  getPaymentByRazorpayOrderId,
  type PaymentOrder,
} from "./payment-store";

/**
 * Centralized object-level access for payment orders.
 *
 * This codebase uses a file JSON store (not Mongoose) and anonymous
 * checkout (no user session). Ownership is proven by an HMAC
 * accessToken issued only at order creation — equivalent to
 * assertOwned(doc, userId) in a session-based multi-tenant app.
 */

export { assertOrderAccess, createOrderAccessToken, notFoundResponse };

export class OwnershipError extends Error {
  constructor(message = "NOT_FOUND") {
    super(message);
    this.name = "OwnershipError";
  }
}

/**
 * Load order by local orderId and prove ownership via accessToken.
 * Throws OwnershipError("NOT_FOUND") on miss or failed ownership —
 * callers must map that to a uniform 404 (never leak existence).
 */
export async function assertOwnedOrder(
  orderId: string,
  accessToken: string | null | undefined
): Promise<PaymentOrder> {
  const doc = await getPaymentByOrderId(orderId);
  if (!doc || !assertOrderAccess(doc, accessToken)) {
    throw new OwnershipError("NOT_FOUND");
  }
  return doc;
}

/**
 * Resolve by Razorpay order id, then prove ownership.
 */
export async function assertOwnedByRazorpayOrderId(
  razorpayOrderId: string,
  accessToken: string | null | undefined
): Promise<PaymentOrder> {
  const doc = await getPaymentByRazorpayOrderId(razorpayOrderId);
  if (!doc || !assertOrderAccess(doc, accessToken)) {
    throw new OwnershipError("NOT_FOUND");
  }
  return doc;
}

/** Strip secrets before returning orders to any client (incl. admin UI). */
export function publicPaymentView(order: PaymentOrder) {
  const { accessToken: _token, ...safe } = order;
  return safe;
}
