import crypto from "node:crypto";
import { PAYMENT_CONFIG } from "./config";

/**
 * Mohur — open-source 0% fee UPI gateway
 * Repo: https://github.com/ashusoni-eng/mohur
 * Docs: https://mohur.sanjeevaniprime.com/docs
 *
 * Money goes straight to your UPI ID. Mohur only confirms via bank email/SMS.
 * Set MOHUR_API_KEY (mhr_test_… or mhr_live_…) in .env / Render.
 */

export type MohurPaymentStatus =
  | "pending"
  | "verifying"
  | "on_hold"
  | "paid"
  | "declined"
  | "expired";

export interface MohurPayment {
  id: string;
  object: "payment";
  status: MohurPaymentStatus;
  amount: number;
  amount_payable: number;
  currency: string;
  title: string;
  reference: string | null;
  note: string | null;
  livemode: boolean;
  customer: {
    name: string | null;
    contact: string | null;
    email: string | null;
  } | null;
  utr: string | null;
  checkout_url: string;
  upi_intent: string;
  created_at: string;
  settled_at: string | null;
}

export interface MohurWebhookEvent {
  id: string;
  type:
    | "payment.created"
    | "payment.paid"
    | "payment.on_hold"
    | "payment.declined"
    | "payment.expired";
  sequence: number;
  livemode: boolean;
  created_at: string;
  data: MohurPayment;
}

function mohurBaseUrl(): string {
  return (
    process.env.MOHUR_API_URL?.replace(/\/$/, "") ||
    "https://mohur.sanjeevaniprime.com"
  );
}

export function isMohurConfigured(): boolean {
  return Boolean(process.env.MOHUR_API_KEY?.trim());
}

export function isMohurTestKey(): boolean {
  const key = process.env.MOHUR_API_KEY ?? "";
  return key.startsWith("mhr_test_");
}

function authHeaders(extra?: Record<string, string>): HeadersInit {
  const key = process.env.MOHUR_API_KEY;
  if (!key) throw new Error("MOHUR_API_KEY is not set");
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    ...extra,
  };
}

export async function createMohurPayment(input: {
  reference: string;
  title?: string;
  note?: string;
  customer?: { name?: string; email?: string; phone?: string };
  redirectUrl?: string;
  amountRupees?: number;
}): Promise<MohurPayment> {
  const amountRupees = input.amountRupees ?? PAYMENT_CONFIG.AMOUNT;
  const amountPaise = Math.round(amountRupees * 100);

  const res = await fetch(`${mohurBaseUrl()}/api/v1/payments`, {
    method: "POST",
    headers: authHeaders({ "Idempotency-Key": input.reference }),
    body: JSON.stringify({
      amount: amountPaise,
      title: input.title ?? PAYMENT_CONFIG.PAYEE_NAME,
      reference: input.reference,
      note: input.note ?? PAYMENT_CONFIG.TRANSACTION_NOTE.slice(0, 50),
      customer: {
        name: input.customer?.name,
        email: input.customer?.email,
        phone: input.customer?.phone,
      },
      redirect_url: input.redirectUrl,
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (body as { error?: string }).error ||
      `Mohur create failed (${res.status})`;
    throw new Error(message);
  }

  return body as MohurPayment;
}

export async function getMohurPayment(
  idOrReference: string
): Promise<MohurPayment> {
  const res = await fetch(
    `${mohurBaseUrl()}/api/v1/payments/${encodeURIComponent(idOrReference)}`,
    { headers: authHeaders(), cache: "no-store" }
  );

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (body as { error?: string }).error ||
      `Mohur lookup failed (${res.status})`;
    throw new Error(message);
  }

  return body as MohurPayment;
}

/** Test keys only — moves a payment to paid / on_hold / declined / expired */
export async function simulateMohurPayment(
  idOrReference: string,
  outcome: "paid" | "on_hold" | "declined" | "expired" = "paid"
): Promise<MohurPayment> {
  if (!isMohurTestKey()) {
    throw new Error("Simulate is only available with a mhr_test_ API key");
  }

  const res = await fetch(
    `${mohurBaseUrl()}/api/v1/payments/${encodeURIComponent(idOrReference)}/simulate`,
    {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ outcome }),
    }
  );

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      (body as { error?: string }).error ||
      `Mohur simulate failed (${res.status})`;
    throw new Error(message);
  }

  return body as MohurPayment;
}

/**
 * Verify Mohur webhook signature.
 * Header format: t=<unix>,v1=<hmac_hex> of `${t}.${rawBody}`
 */
export function verifyMohurWebhook(
  rawBody: string,
  signatureHeader: string | null,
  secret = process.env.MOHUR_WEBHOOK_SECRET ?? ""
): boolean {
  if (!secret || !signatureHeader) return false;

  const parts = Object.fromEntries(
    signatureHeader.split(",").map((p) => {
      const [k, ...rest] = p.split("=");
      return [k.trim(), rest.join("=").trim()];
    })
  );

  const t = parts.t;
  const v1 = parts.v1;
  if (!t || !v1) return false;

  const age = Math.abs(Date.now() / 1000 - Number(t));
  if (Number.isNaN(age) || age > 300) return false;

  const want = crypto
    .createHmac("sha256", secret)
    .update(`${t}.${rawBody}`)
    .digest("hex");

  try {
    return (
      v1.length === want.length &&
      crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(want))
    );
  } catch {
    return false;
  }
}
