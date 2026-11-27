/**
 * ============================================================
 * PAYMENT CONFIG
 * ============================================================
 * Amount stays ₹1 for now. Razorpay live keys live in .env.
 */

export const PAYMENT_CONFIG = {
  /** Display / notes only — settlement is via Razorpay bank account */
  UPI_ID: "9599566502@ptsbi",

  /** Participation fee in Indian Rupees */
  AMOUNT: 1,

  PAYEE_NAME: "Student Participation",
  TRANSACTION_NOTE: "Student Participation Fee",
  CURRENCY: "INR",
} as const;

export const STORAGE_KEY = "student_participation_submissions";
export const PAYMENT_SESSION_KEY = "student_participation_payment";
