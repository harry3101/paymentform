"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { PAYMENT_CONFIG, PAYMENT_SESSION_KEY } from "@/lib/config";
import {
  createSubmissionId,
  saveSubmission,
} from "@/lib/storage";
import {
  formatAmountINR,
  isValidIndianPhone,
  normalizeIndianPhone,
} from "@/lib/upi";

type FormState = {
  fullName: string;
  email: string;
  phone: string;
  college: string;
  courseYear: string;
  notes: string;
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const INITIAL_FORM: FormState = {
  fullName: "",
  email: "",
  phone: "",
  college: "",
  courseYear: "",
  notes: "",
};

type PaymentPhase = "idle" | "awaiting" | "success" | "cancelled" | "error";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (response: unknown) => void) => void;
    };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function StudentParticipationForm() {
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [paymentPhase, setPaymentPhase] = useState<PaymentPhase>("idle");
  const [orderId, setOrderId] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const amountLabel = useMemo(
    () => formatAmountINR(PAYMENT_CONFIG.AMOUNT),
    []
  );

  const paymentConfirmed = paymentPhase === "success";

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(PAYMENT_SESSION_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as {
        orderId?: string;
        paymentId?: string;
        status?: string;
      };
      if (data.orderId) setOrderId(data.orderId);
      if (data.paymentId) setPaymentId(data.paymentId);
      if (data.status === "paid") setPaymentPhase("success");
    } catch {
      /* ignore */
    }
  }, []);

  function markPaymentSuccess(oid: string, pid: string) {
    setOrderId(oid);
    setPaymentId(pid);
    setPaymentPhase("success");
    setIsPaying(false);
    sessionStorage.setItem(
      PAYMENT_SESSION_KEY,
      JSON.stringify({
        orderId: oid,
        paymentId: pid,
        status: "paid",
        at: Date.now(),
      })
    );
  }

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function validate(): boolean {
    const next: FormErrors = {};

    if (!form.fullName.trim()) next.fullName = "Full name is required.";
    if (!form.email.trim()) {
      next.email = "Email is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = "Enter a valid email address.";
    }
    if (!form.phone.trim()) {
      next.phone = "Phone number is required.";
    } else if (!isValidIndianPhone(form.phone)) {
      next.phone = "Enter a valid 10-digit Indian mobile number.";
    }
    if (!form.college.trim()) next.college = "College / school name is required.";
    if (!form.courseYear.trim()) next.courseYear = "Course / year is required.";

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handlePay() {
    if (!validate()) {
      document
        .getElementById("student-form")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }

    setIsPaying(true);
    setPayError(null);
    setSubmitError(null);

    try {
      const ready = await loadRazorpayScript();
      if (!ready || !window.Razorpay) {
        setPayError("Could not load Razorpay Checkout. Check your network.");
        setPaymentPhase("error");
        setIsPaying(false);
        return;
      }

      const res = await fetch("/api/payment/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          college: form.college.trim(),
          courseYear: form.courseYear.trim(),
          notes: form.notes.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setPayError(data.error || "Could not start payment.");
        setPaymentPhase("error");
        setIsPaying(false);
        return;
      }

      setOrderId(data.orderId);
      setPaymentPhase("awaiting");
      sessionStorage.setItem(
        PAYMENT_SESSION_KEY,
        JSON.stringify({
          orderId: data.orderId,
          status: "awaiting",
          at: Date.now(),
        })
      );

      const publicKey =
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        data.key_id ||
        data.keyId;

      if (!publicKey) {
        setPayError("Missing NEXT_PUBLIC_RAZORPAY_KEY_ID in environment.");
        setPaymentPhase("error");
        setIsPaying(false);
        return;
      }

      const rzpOrderId = data.order_id || data.razorpayOrderId;

      const rzp = new window.Razorpay({
        key: publicKey,
        amount: data.amount,
        currency: data.currency,
        name: PAYMENT_CONFIG.PAYEE_NAME,
        description: PAYMENT_CONFIG.TRANSACTION_NOTE,
        order_id: rzpOrderId,
        prefill: {
          name: data.student.fullName,
          email: data.student.email,
          contact: data.student.phone,
        },
        theme: { color: "#1fb87e" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch("/api/verify-payment", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                orderId: data.orderId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.ok) {
              setPayError(verifyData.error || "Payment verification failed.");
              setPaymentPhase("error");
              setIsPaying(false);
              return;
            }
            markPaymentSuccess(
              data.orderId,
              response.razorpay_payment_id
            );
          } catch {
            setPayError("Verification network error.");
            setPaymentPhase("error");
            setIsPaying(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsPaying(false);
            setPaymentPhase((prev) => {
              if (prev === "success") return prev;
              setPayError("Payment cancelled. You can try again.");
              return "cancelled";
            });
          },
        },
      });

      rzp.on("payment.failed", (response: unknown) => {
        const desc =
          (response as { error?: { description?: string } })?.error
            ?.description || "Payment failed. Please try again.";
        setPayError(desc);
        setPaymentPhase("error");
        setIsPaying(false);
      });

      rzp.open();
      setIsPaying(false);
    } catch {
      setPayError("Network error while starting payment.");
      setPaymentPhase("error");
      setIsPaying(false);
    }
  }

  function handleResetPayment() {
    setPaymentPhase("idle");
    setOrderId(null);
    setPaymentId(null);
    setIsPaying(false);
    setPayError(null);
    sessionStorage.removeItem(PAYMENT_SESSION_KEY);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    if (!validate()) return;

    if (!paymentConfirmed) {
      setSubmitError("Please complete the payment to submit the form.");
      return;
    }

    setIsSubmitting(true);

    try {
      const record = {
        id: createSubmissionId(),
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        phone: normalizeIndianPhone(form.phone),
        college: form.college.trim(),
        courseYear: form.courseYear.trim(),
        notes: form.notes.trim(),
        amount: PAYMENT_CONFIG.AMOUNT,
        upiId: PAYMENT_CONFIG.UPI_ID,
        paymentStatus: "paid" as const,
        paymentRef: paymentId || orderId,
        createdAt: new Date().toISOString(),
      };

      saveSubmission(record);

      try {
        await fetch("/api/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(record),
        });
      } catch {
        /* localStorage already saved */
      }

      sessionStorage.removeItem(PAYMENT_SESSION_KEY);
      setSubmitted(true);
      setForm(INITIAL_FORM);
    } catch {
      setSubmitError("Something went wrong while saving. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <section className="animate-fade-up mx-auto w-full max-w-lg rounded-3xl bg-white/85 p-8 shadow-soft backdrop-blur-sm sm:p-10">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-mint-500/15 animate-check-pop">
          <svg
            viewBox="0 0 24 24"
            className="h-8 w-8 text-mint-600"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
        <h2 className="font-display text-center text-2xl font-bold text-ink-900">
          Thank you!
        </h2>
        <p className="mt-3 text-center text-ink-700/80">
          Your participation form has been submitted successfully.
          {paymentId ? (
            <>
              {" "}
              Payment ID: <span className="font-semibold">{paymentId}</span>
            </>
          ) : null}
        </p>
        <button
          type="button"
          className="btn-secondary mt-8"
          onClick={() => {
            setSubmitted(false);
            handleResetPayment();
          }}
        >
          Submit another response
        </button>
      </section>
    );
  }

  return (
    <form
      id="student-form"
      onSubmit={handleSubmit}
      className="animate-fade-up mx-auto w-full max-w-lg space-y-6"
      noValidate
    >
      <section className="rounded-3xl bg-white/85 p-6 shadow-soft backdrop-blur-sm sm:p-8">
        <h2 className="font-display text-lg font-bold text-ink-900">
          Student details
        </h2>
        <p className="mt-1 text-sm text-ink-700/70">
          All fields marked with * are required.
        </p>

        <div className="mt-6 space-y-4">
          <div>
            <label htmlFor="fullName" className="field-label">
              Full Name *
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              autoComplete="name"
              className="field-input"
              placeholder="e.g. Ananya Sharma"
              value={form.fullName}
              onChange={(e) => updateField("fullName", e.target.value)}
            />
            {errors.fullName ? (
              <p className="field-error">{errors.fullName}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="email" className="field-label">
              Email *
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              className="field-input"
              placeholder="you@college.edu"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
            />
            {errors.email ? <p className="field-error">{errors.email}</p> : null}
          </div>

          <div>
            <label htmlFor="phone" className="field-label">
              Phone Number *
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              inputMode="numeric"
              className="field-input"
              placeholder="10-digit Indian mobile"
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
            />
            {errors.phone ? <p className="field-error">{errors.phone}</p> : null}
          </div>

          <div>
            <label htmlFor="college" className="field-label">
              College / School Name *
            </label>
            <input
              id="college"
              name="college"
              type="text"
              className="field-input"
              placeholder="Your institution"
              value={form.college}
              onChange={(e) => updateField("college", e.target.value)}
            />
            {errors.college ? (
              <p className="field-error">{errors.college}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="courseYear" className="field-label">
              Course / Year *
            </label>
            <input
              id="courseYear"
              name="courseYear"
              type="text"
              className="field-input"
              placeholder="e.g. B.Tech CSE — 2nd Year"
              value={form.courseYear}
              onChange={(e) => updateField("courseYear", e.target.value)}
            />
            {errors.courseYear ? (
              <p className="field-error">{errors.courseYear}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="notes" className="field-label">
              Additional notes{" "}
              <span className="font-normal text-ink-700/50">(optional)</span>
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={3}
              className="field-input resize-y"
              placeholder="Anything we should know?"
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
            />
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-mint-500/20 bg-gradient-to-br from-white/95 via-white/90 to-mint-500/10 p-6 shadow-soft backdrop-blur-sm sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink-900">
              Participation fee
            </h2>
            <p className="mt-1 text-sm text-ink-700/70">
              Secure pay with Razorpay (UPI / cards / wallets)
            </p>
          </div>
          <p className="font-display text-3xl font-extrabold tracking-tight text-ink-900">
            {amountLabel}
          </p>
        </div>

        {paymentConfirmed ? (
          <div
            className="mt-5 flex items-center gap-3 rounded-2xl border border-mint-500/30 bg-mint-500/10 px-4 py-3 animate-fade-up"
            role="status"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-mint-500 text-white animate-check-pop">
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                aria-hidden
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </span>
            <div>
              <p className="font-display font-bold text-mint-600">
                Payment Successful ✅
              </p>
              {paymentId ? (
                <p className="text-xs text-ink-700/70">ID: {paymentId}</p>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="btn-primary mt-5"
              onClick={handlePay}
              disabled={isPaying || paymentPhase === "awaiting"}
            >
              {isPaying ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Starting Razorpay…
                </>
              ) : (
                <>Pay {amountLabel}</>
              )}
            </button>

            {payError ? (
              <p className="mt-3 text-sm font-medium text-coral-600" role="alert">
                {payError}
              </p>
            ) : null}

            {paymentPhase === "cancelled" || paymentPhase === "error" ? (
              <div className="mt-4 space-y-2">
                {paymentPhase === "cancelled" ? (
                  <p className="text-sm font-medium text-coral-600">
                    Payment was cancelled. You can try again.
                  </p>
                ) : null}
                <button
                  type="button"
                  className="w-full text-center text-sm font-medium text-ink-700/60 underline-offset-2 hover:underline"
                  onClick={handleResetPayment}
                >
                  Reset payment
                </button>
              </div>
            ) : null}
          </>
        )}

        {!paymentConfirmed ? (
          <p className="mt-4 text-sm font-medium text-ink-700/70">
            Please complete the payment to submit the form.
          </p>
        ) : null}
      </section>

      <section className="rounded-3xl bg-white/85 p-6 shadow-soft backdrop-blur-sm sm:p-8">
        {submitError ? (
          <p className="mb-4 text-sm font-medium text-coral-600" role="alert">
            {submitError}
          </p>
        ) : null}

        <button
          type="submit"
          className="btn-primary"
          disabled={!paymentConfirmed || isSubmitting}
          aria-disabled={!paymentConfirmed || isSubmitting}
        >
          {isSubmitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Submitting…
            </>
          ) : (
            "Submit Form"
          )}
        </button>

        {!paymentConfirmed ? (
          <p className="mt-3 text-center text-xs text-ink-700/55">
            Submit stays disabled until Razorpay confirms payment.
          </p>
        ) : null}
      </section>
    </form>
  );
}
