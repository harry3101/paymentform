import {
  assertOrderAccess,
  assertPaidAccess,
  createOrderAccessToken,
  notFoundResponse,
} from "./order-access";
import {
  getPaymentByOrderId,
  getPaymentByRazorpayOrderId,
  isExpired,
  type PaymentOrder,
} from "./payment-store";

/**
 * Centralized object-level access for payment orders.
 *
 * Participants live in MongoDB Atlas. Checkout is anonymous (no user
 * session). Ownership is proven by an HMAC accessToken issued only at
 * order creation — equivalent to assertOwned(doc, userId) in a
 * session-based multi-tenant app.
 *
 * Pending/unpaid tokens must NOT unlock paid-only routes.
 */

export {
  assertOrderAccess,
  assertPaidAccess,
  createOrderAccessToken,
  notFoundResponse,
};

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
  accessToken: string | null | undefined,
  options?: { requirePaid?: boolean }
): Promise<PaymentOrder> {
  const doc = await getPaymentByOrderId(orderId);
  if (!doc || isExpired(doc)) {
    throw new OwnershipError("NOT_FOUND");
  }
  const ok = options?.requirePaid
    ? assertPaidAccess(doc, accessToken)
    : assertOrderAccess(doc, accessToken);
  if (!ok) {
    throw new OwnershipError("NOT_FOUND");
  }
  return doc;
}

/**
 * Resolve by Razorpay order id, then prove ownership.
 */
export async function assertOwnedByRazorpayOrderId(
  razorpayOrderId: string,
  accessToken: string | null | undefined,
  options?: { requirePaid?: boolean }
): Promise<PaymentOrder> {
  const doc = await getPaymentByRazorpayOrderId(razorpayOrderId);
  if (!doc || isExpired(doc)) {
    throw new OwnershipError("NOT_FOUND");
  }
  const ok = options?.requirePaid
    ? assertPaidAccess(doc, accessToken)
    : assertOrderAccess(doc, accessToken);
  if (!ok) {
    throw new OwnershipError("NOT_FOUND");
  }
  return doc;
}

/** Strip secrets before returning orders to any client (incl. admin UI). */
export function publicPaymentView(order: PaymentOrder) {
  const { accessToken: _token, signature: _sig, ...safe } = order;
  return safe;
}
