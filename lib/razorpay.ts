import crypto from "crypto";
import Razorpay from "razorpay";
import { PAYMENT_CONFIG } from "./config";

/**
 * Razorpay Standard Checkout helpers.
 * Docs: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/
 *
 * KEY_SECRET stays server-side only. Frontend uses NEXT_PUBLIC_RAZORPAY_KEY_ID.
 */

export class RazorpayAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RazorpayAuthError";
  }
}

export function getRazorpayConfig() {
  const keyId =
    process.env.RAZORPAY_KEY_ID?.trim() ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ||
    "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "";

  return {
    keyId,
    keySecret,
    webhookSecret,
    isConfigured: Boolean(keyId && keySecret),
  };
}

export function getRazorpayClient(): Razorpay {
  const { keyId, keySecret, isConfigured } = getRazorpayConfig();
  if (!isConfigured) {
    throw new RazorpayAuthError(
      "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET."
    );
  }
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

export function amountToPaise(amountInr: number = PAYMENT_CONFIG.AMOUNT): number {
  return Math.round(amountInr * 100);
}

export async function createRazorpayOrder(options: {
  receipt: string;
  amountInr?: number;
  amountPaise?: number;
  notes?: Record<string, string>;
}): Promise<{ id: string; amount: number; currency: string }> {
  const amount =
    options.amountPaise ??
    amountToPaise(options.amountInr ?? PAYMENT_CONFIG.AMOUNT);

  if (!Number.isFinite(amount) || amount < 100) {
    throw new Error("Amount must be at least 100 paise (₹1).");
  }

  try {
    const client = getRazorpayClient();
    const order = await client.orders.create({
      amount,
      currency: PAYMENT_CONFIG.CURRENCY,
      receipt: options.receipt.slice(0, 40),
      notes: options.notes ?? {},
    });

    return {
      id: String(order.id),
      amount: Number(order.amount),
      currency: String(order.currency || PAYMENT_CONFIG.CURRENCY),
    };
  } catch (err) {
    const status = (err as { statusCode?: number })?.statusCode;
    const description =
      (err as { error?: { description?: string } })?.error?.description ||
      (err instanceof Error ? err.message : "Failed to create Razorpay order");

    if (status === 401 || /authentication|auth/i.test(description)) {
      throw new RazorpayAuthError(description);
    }
    throw new Error(description);
  }
}

/**
 * HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
 */
export function verifyCheckoutSignature(options: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const { keySecret, isConfigured } = getRazorpayConfig();
  if (!isConfigured) return false;
  if (!options.orderId || !options.paymentId || !options.signature) return false;

  const body = `${options.orderId}|${options.paymentId}`;
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(body)
    .digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(String(options.signature));
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function verifyWebhookSignature(
  rawBody: string,
  signature: string
): boolean {
  const { webhookSecret } = getRazorpayConfig();
  if (!webhookSecret || !signature) return false;

  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");

  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function fetchRazorpayOrderStatus(
  razorpayOrderId: string
): Promise<"created" | "attempted" | "paid"> {
  const client = getRazorpayClient();
  const order = await client.orders.fetch(razorpayOrderId);
  return (String(order.status || "created") as
    | "created"
    | "attempted"
    | "paid");
}

export async function fetchRazorpayPayment(paymentId: string): Promise<{
  id: string;
  order_id: string;
  status: string;
  amount: number;
  currency: string;
}> {
  const client = getRazorpayClient();
  const payment = await client.payments.fetch(paymentId);
  return {
    id: String(payment.id),
    order_id: String(payment.order_id || ""),
    status: String(payment.status || ""),
    amount: Number(payment.amount),
    currency: String(payment.currency || "INR"),
  };
}

export async function fetchOrderPayments(razorpayOrderId: string): Promise<
  Array<{ id: string; status: string }>
> {
  try {
    const client = getRazorpayClient();
    const result = await client.orders.fetchPayments(razorpayOrderId);
    const items = (result as { items?: Array<{ id: string; status: string }> })
      .items;
    return items ?? [];
  } catch {
    return [];
  }
}
