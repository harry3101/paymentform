/**
 * ============================================================
 * PAYMENT CONFIG — edit these values to customize the form
 * ============================================================
 *
 * UPI settlement target is configured inside your Mohur account
 * (Configuration → UPI accounts). Keep UPI_ID here in sync for display.
 *
 * Gateway: Mohur (https://github.com/ashusoni-eng/mohur) — 0% fee.
 * Secrets live in .env — see .env.example:
 *   MOHUR_API_KEY, MOHUR_API_URL, MOHUR_WEBHOOK_SECRET, NEXT_PUBLIC_APP_URL
 */

export const PAYMENT_CONFIG = {
  /** Display only — actual settle VPA is set in Mohur dashboard */
  UPI_ID: "9599566502@ptsbi",

  /** Participation fee in Indian Rupees */
  AMOUNT: 499,

  /** Name / title shown on the Mohur payment */
  PAYEE_NAME: "Student Participation",

  /** Note / description on the UPI transaction (max ~50 chars for Mohur) */
  TRANSACTION_NOTE: "Student Participation Fee",

  /** Currency code for UPI (always INR for Indian UPI) */
  CURRENCY: "INR",
} as const;

export const STORAGE_KEY = "student_participation_submissions";
export const PAYMENT_SESSION_KEY = "student_participation_payment";
