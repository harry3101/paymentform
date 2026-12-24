/**
 * ============================================================
 * PAYMENT CONFIG
 * ============================================================
 * Regular fee ₹129 · Early bird ₹99. Razorpay keys live in .env.
 * Set PAYMENT_FORCE_AMOUNT_INR to 1 for test charges; null = live fees.
 */

export const PAYMENT_CONFIG = {
  /** Display / notes only — settlement is via Razorpay bank account */
  UPI_ID: "9599566502@ptsbi",

  /** Regular participation fee (INR) */
  AMOUNT: 129,

  /** Early bird fee while an active early_bird banner is open (INR) */
  EARLY_BIRD_AMOUNT: 99,

  PAYEE_NAME: "Student Participation",
  TRANSACTION_NOTE: "Student Participation Fee",
  CURRENCY: "INR",
} as const;

/**
 * Override charged amount for testing (Razorpay). `null` = live pricing.
 */
export const PAYMENT_FORCE_AMOUNT_INR: number | null = null;

/** Set false to close new registrations (banner, /register, and payment create). */
export const REGISTRATION_OPEN = false;

export const STORAGE_KEY = "student_participation_submissions";
export const PAYMENT_SESSION_KEY = "student_participation_payment";
