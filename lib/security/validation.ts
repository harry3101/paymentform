import { z } from "zod";
import { parsePhoneNumberFromString } from "libphonenumber-js";

/** Feature flag — safest default is one paid registration per email/phone. */
export const ALLOW_MULTIPLE_REGISTRATIONS_PER_EMAIL =
  process.env.ALLOW_MULTIPLE_REGISTRATIONS_PER_EMAIL === "true";

const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}\s.'-]{0,78}[\p{L}\p{M}.]?$/u;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** E.164 with default region IN. Returns null if invalid. */
export function normalizePhoneE164(
  phone: string,
  defaultCountry: "IN" = "IN"
): string | null {
  const parsed = parsePhoneNumberFromString(phone.trim(), defaultCountry);
  if (!parsed || !parsed.isValid()) return null;
  return parsed.format("E.164");
}

/**
 * Last 10 national digits — used for duplicate matching (ignore country code).
 * "+91 98765 43210", "09876543210", "9876543210" → "9876543210"
 */
export function phoneLast10(phone: string): string | null {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.slice(-10);
}

export const createPaymentSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .refine((v) => NAME_RE.test(v), "fullName is invalid")
      .refine((v) => !/[<>\u0000-\u001F]/.test(v), "fullName is invalid"),
    username: z
      .string()
      .trim()
      .transform((v) => v.replace(/^@/, "").toLowerCase())
      .pipe(z.string().regex(/^[a-z0-9_]{3,24}$/)),
    email: z.string().trim().email().max(254).transform(normalizeEmail),
    phone: z.string().trim().min(8).max(20),
    college: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .refine((v) => !/[<>\u0000-\u001F]/.test(v), "college is invalid"),
    courseYear: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .refine((v) => !/[<>\u0000-\u001F]/.test(v), "courseYear is invalid"),
    notes: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !/[<>\u0000-\u001F]/.test(v), "notes is invalid")
      .optional()
      .default(""),
    couponCode: z.string().trim().max(40).optional(),
  })
  .strict();

export const verifyPaymentSchema = z
  .object({
    pendingRef: z.string().trim().min(8).max(80).optional(),
    orderId: z.string().trim().min(8).max(80).optional(),
    pendingToken: z.string().trim().min(16).max(200).optional(),
    accessToken: z.string().trim().min(16).max(200).optional(),
    razorpay_order_id: z.string().trim().min(8).max(64),
    razorpay_payment_id: z.string().trim().min(8).max(64),
    razorpay_signature: z.string().trim().min(16).max(200),
  })
  .strict()
  .refine((v) => Boolean(v.pendingRef || v.orderId), {
    message: "pendingRef is required",
  });

/** Allow-list only — unknown fields (role, status, amount, …) → 400 via .strict(). */
export const submitSchema = z
  .object({
    fullName: z.string().trim().min(2).max(80),
    email: z.string().trim().email().transform(normalizeEmail),
    phone: z.string().trim().min(8).max(20),
    username: z.string().trim().max(24).optional(),
    college: z.string().trim().max(120).optional(),
    courseYear: z.string().trim().max(60).optional(),
    notes: z
      .string()
      .trim()
      .max(500)
      .optional()
      .default(""),
    orderId: z.string().trim().min(8).max(80),
    accessToken: z.string().trim().min(16).max(200),
  })
  .strict();

export function zodFieldErrors(err: z.ZodError): string[] {
  return err.issues.map((i) => i.path.join(".") || "body").filter(Boolean);
}
