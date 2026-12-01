"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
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
  username: string;
  email: string;
  phone: string;
  college: string;
  courseYear: string;
  notes: string;
};

type FormErrors = Partial<Record<keyof FormState, string>>;

const INITIAL_FORM: FormState = {
  fullName: "",
  username: "",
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
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [isPaying, setIsPaying] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [payableAmount, setPayableAmount] = useState(PAYMENT_CONFIG.AMOUNT);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [usernameChecking, setUsernameChecking] = useState(false);
  const [usernameTaken, setUsernameTaken] = useState(false);
  const usernameCheckSeq = useRef(0);

  const amountLabel = useMemo(
    () => formatAmountINR(payableAmount),
    [payableAmount]
  );
  const originalAmountLabel = useMemo(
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
        participantId?: string;
        accessToken?: string;
        paymentId?: string;
        status?: string;
      };
      if (data.orderId) setOrderId(data.orderId);
      if (data.participantId) setParticipantId(data.participantId);
      if (data.accessToken) setAccessToken(data.accessToken);
      if (data.paymentId) setPaymentId(data.paymentId);
      // Only restore paid UI if we still have the ownership token
      if (data.status === "paid" && data.accessToken) {
        setPaymentPhase("success");
      }
    } catch {
      /* ignore */
    }
  }, []);

  function markPaymentSuccess(
    oid: string,
    token: string,
    pid: string,
    partId?: string | null
  ) {
    setOrderId(oid);
    setAccessToken(token);
    setPaymentId(pid);
    if (partId) setParticipantId(partId);
    setPaymentPhase("success");
    setIsPaying(false);
    sessionStorage.setItem(
      PAYMENT_SESSION_KEY,
      JSON.stringify({
        orderId: oid,
        participantId: partId || participantId,
        accessToken: token,
        paymentId: pid,
        status: "paid",
        at: Date.now(),
      })
    );
  }

  async function applyCoupon() {
    const code = couponInput.trim();
    if (!code) {
      setCouponError("Enter a coupon code");
      return;
    }
    setCouponBusy(true);
    setCouponError(null);
    setCouponMessage(null);
    try {
      const res = await fetch("/api/coupon/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAppliedCoupon(null);
        setDiscountPercent(0);
        setPayableAmount(PAYMENT_CONFIG.AMOUNT);
        setCouponError(data.error || "Invalid coupon");
        return;
      }
      setAppliedCoupon(data.couponCode);
      setDiscountPercent(data.discountPercent);
      setPayableAmount(data.discountedAmount);
      setCouponMessage(data.message || "Coupon applied");
      setCouponInput(data.couponCode);
    } catch {
      setCouponError("Could not validate coupon. Try again.");
    } finally {
      setCouponBusy(false);
    }
  }

  function clearCoupon() {
    setCouponInput("");
    setAppliedCoupon(null);
    setDiscountPercent(0);
    setPayableAmount(PAYMENT_CONFIG.AMOUNT);
    setCouponMessage(null);
    setCouponError(null);
  }

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === "username") {
      setUsernameTaken(false);
    }
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  useEffect(() => {
    const username = form.username.trim().replace(/^@/, "").toLowerCase();
    if (!username || !/^[a-z0-9_]{3,24}$/.test(username)) {
      setUsernameChecking(false);
      setUsernameTaken(false);
      return;
    }

    const seq = ++usernameCheckSeq.current;
    setUsernameChecking(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/check-username", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username }),
        });
        const data = await res.json().catch(() => null);
        if (seq !== usernameCheckSeq.current) return;
        if (data?.ok && data.available === false) {
          setUsernameTaken(true);
          setErrors((prev) => ({
            ...prev,
            username: data.error || "Username already taken",
          }));
        } else {
          setUsernameTaken(false);
          setErrors((prev) => {
            if (prev.username !== "Username already taken") return prev;
            const next = { ...prev };
            delete next.username;
            return next;
          });
        }
      } catch {
        if (seq !== usernameCheckSeq.current) return;
      } finally {
        if (seq === usernameCheckSeq.current) setUsernameChecking(false);
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [form.username]);

  function validate(): boolean {
    const next: FormErrors = {};

    if (!form.fullName.trim()) next.fullName = "Full name is required.";
    const username = form.username.trim().replace(/^@/, "").toLowerCase();
    if (!username) {
      next.username = "Username is required.";
    } else if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      next.username =
        "Use 3–24 characters: letters, numbers, or underscore only.";
    } else if (usernameTaken) {
      next.username = "Username already taken";
    }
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
          username: form.username.trim().replace(/^@/, "").toLowerCase(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          college: form.college.trim(),
          courseYear: form.courseYear.trim(),
          notes: form.notes.trim(),
          couponCode: appliedCoupon || undefined,
        }),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.ok) {
        if (data?.code === "USERNAME_TAKEN") {
          setUsernameTaken(true);
          setErrors((prev) => ({
            ...prev,
            username: data.message || data.error || "Username already taken",
          }));
        } else if (data?.code === "ALREADY_REGISTERED") {
          const field = data.field === "phone" ? "phone" : "email";
          setErrors((prev) => ({
            ...prev,
            [field]:
              data.message ||
              data.error ||
              "Already registered. Payment was completed earlier.",
          }));
        }
        setPayError(
          data.message || data.error || "Could not start payment."
        );
        setPaymentPhase("error");
        setIsPaying(false);
        return;
      }

      if (typeof data.amountInr === "number") {
        setPayableAmount(data.amountInr);
      }
      if (typeof data.discountPercent === "number") {
        setDiscountPercent(data.discountPercent);
      }
      if (data.couponCode) setAppliedCoupon(data.couponCode);

      const pendingRef = data.pendingRef || data.orderId;
      const pendingToken = data.pendingToken || data.accessToken;
      setOrderId(pendingRef);
      setParticipantId(null);
      setAccessToken(pendingToken);
      setPaymentPhase("awaiting");
      sessionStorage.setItem(
        PAYMENT_SESSION_KEY,
        JSON.stringify({
          orderId: pendingRef,
          pendingRef,
          pendingToken,
          accessToken: pendingToken,
          participantId: null,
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
        theme: { color: "#6a1b9a" },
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
                pendingRef,
                pendingToken,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok || !verifyData.ok) {
              setPayError(
                verifyData.message ||
                  verifyData.error ||
                  "Payment verification failed."
              );
              setPaymentPhase("error");
              setIsPaying(false);
              return;
            }
            const paidOrderId = verifyData.orderId || pendingRef;
            const paidToken =
              verifyData.accessToken || pendingToken;
            markPaymentSuccess(
              paidOrderId,
              paidToken,
              response.razorpay_payment_id,
              verifyData.participantId || null
            );

            // Finalize registration + send confirmation mail (with username)
            try {
              const submitRes = await fetch("/api/submit", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  fullName: form.fullName.trim(),
                  username: form.username
                    .trim()
                    .replace(/^@/, "")
                    .toLowerCase(),
                  email: form.email.trim().toLowerCase(),
                  phone: form.phone.trim(),
                  college: form.college.trim(),
                  courseYear: form.courseYear.trim(),
                  notes: form.notes.trim(),
                  orderId: paidOrderId,
                  accessToken: paidToken,
                }),
              });
              const submitData = await submitRes.json().catch(() => null);
              if (submitRes.ok && submitData?.ok) {
                if (submitData.participantId) {
                  setParticipantId(submitData.participantId);
                }
                sessionStorage.removeItem(PAYMENT_SESSION_KEY);
                setSubmitted(true);
                setForm(INITIAL_FORM);
              }
            } catch {
              /* user can still click Submit manually */
            }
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
    setParticipantId(null);
    setAccessToken(null);
    setPaymentId(null);
    setIsPaying(false);
    setPayError(null);
    sessionStorage.removeItem(PAYMENT_SESSION_KEY);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    if (!validate()) return;

    if (!paymentConfirmed || !orderId || !accessToken) {
      setSubmitError("Please complete the payment to submit the form.");
      return;
    }

    setIsSubmitting(true);

    try {
      const record = {
        id: createSubmissionId(),
        fullName: form.fullName.trim(),
        username: form.username.trim().replace(/^@/, "").toLowerCase(),
        email: form.email.trim().toLowerCase(),
        phone: normalizeIndianPhone(form.phone),
        college: form.college.trim(),
        courseYear: form.courseYear.trim(),
        notes: form.notes.trim(),
        amount: payableAmount,
        upiId: PAYMENT_CONFIG.UPI_ID,
        paymentStatus: "paid" as const,
        paymentRef: paymentId || orderId,
        createdAt: new Date().toISOString(),
      };

      saveSubmission(record);

      try {
        const submitRes = await fetch("/api/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: record.fullName,
            username: record.username,
            email: record.email,
            phone: record.phone,
            college: record.college,
            courseYear: record.courseYear,
            notes: record.notes,
            orderId,
            accessToken,
          }),
        });
        const submitData = await submitRes.json().catch(() => null);
        if (!submitRes.ok || !submitData?.ok) {
          setSubmitError(
            submitData?.message ||
              submitData?.error ||
              `Could not confirm submission (HTTP ${submitRes.status}).`
          );
          setIsSubmitting(false);
          return;
        }
        if (submitData.participantId) {
          setParticipantId(submitData.participantId);
        }
      } catch {
        setSubmitError("Network error while submitting. Please try again.");
        setIsSubmitting(false);
        return;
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
      <section className="glass-card animate-fade-up mx-auto w-full max-w-lg">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-neon-purple/20 animate-check-pop shadow-glow-sm">
          <svg
            viewBox="0 0 24 24"
            className="h-8 w-8 text-neon-pink"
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
        <h2 className="font-display text-center text-2xl font-bold text-white">
          Thank you!
        </h2>
        <p className="mt-3 text-center text-white/70">
          Your participation form has been submitted successfully.
          A thank-you email with your payment receipt and WhatsApp community link has been sent.
        </p>
        {participantId ? (
          <p className="mt-4 text-center text-sm text-white/80">
            Participant ID:{" "}
            <span className="font-mono text-lg font-bold tracking-wider text-neon-pink">
              {participantId}
            </span>
          </p>
        ) : null}
        {paymentId ? (
          <p className="mt-2 text-center text-xs text-white/50">
            Payment ID: {paymentId}
          </p>
        ) : null}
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
      <section className="glass-card">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-mist-400">
          // STUDENT DETAILS
        </p>
        <h2 className="mt-2 font-display text-lg font-bold text-white">
          Your information
        </h2>
        <p className="mt-1 text-sm text-white/55">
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
            <label htmlFor="username" className="field-label">
              Username *
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              className="field-input"
              placeholder="e.g. ananya_sharma"
              value={form.username}
              onChange={(e) =>
                updateField(
                  "username",
                  e.target.value.replace(/\s+/g, "").toLowerCase()
                )
              }
            />
            {errors.username ? (
              <p className="field-error">{errors.username}</p>
            ) : usernameChecking ? (
              <p className="mt-1.5 text-xs text-white/45">Checking username…</p>
            ) : (
              <p className="mt-1.5 text-xs text-white/45">
                3–24 characters · letters, numbers, underscore
              </p>
            )}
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
              <span className="font-normal text-white/40">(optional)</span>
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

      <section className="glass-card">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-mist-400">
          // COUPON
        </p>
        <h2 className="mt-2 font-display text-lg font-bold text-white">
          Apply coupon
        </h2>
        <p className="mt-1 text-sm text-white/55">
          Enter a code from the early-bird / promo offer to get a discount.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            className="field-input uppercase tracking-wider"
            placeholder="COUPON CODE"
            value={couponInput}
            disabled={paymentConfirmed || couponBusy}
            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void applyCoupon();
              }
            }}
          />
          <button
            type="button"
            className="rounded-full border border-neon-purple/40 bg-neon-deep/80 px-5 py-3 text-sm font-bold text-white transition hover:bg-neon-violet disabled:opacity-50"
            disabled={paymentConfirmed || couponBusy}
            onClick={() => void applyCoupon()}
          >
            {couponBusy ? "Checking…" : "Apply"}
          </button>
        </div>
        {couponError ? (
          <p className="mt-2 text-sm font-medium text-coral-500" role="alert">
            {couponError}
          </p>
        ) : null}
        {couponMessage && appliedCoupon ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            <span>
              <strong>{appliedCoupon}</strong> — {discountPercent}% off
            </span>
            {!paymentConfirmed ? (
              <button
                type="button"
                className="text-xs underline opacity-80 hover:opacity-100"
                onClick={clearCoupon}
              >
                Remove
              </button>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="glass-card">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-mist-400">
              // PAYMENT
            </p>
            <h2 className="mt-2 font-display text-lg font-bold text-white">
              Participation fee
            </h2>
            <p className="mt-1 text-sm text-white/55">
              Secure pay with Razorpay (UPI / cards / wallets)
            </p>
          </div>
          <div className="text-right">
            {discountPercent > 0 ? (
              <p className="text-sm text-white/40 line-through">
                {originalAmountLabel}
              </p>
            ) : null}
            <p className="font-display text-3xl font-extrabold tracking-tight text-white">
              {amountLabel}
            </p>
          </div>
        </div>

        {paymentConfirmed ? (
          <div
            className="mt-5 flex items-center gap-3 rounded-2xl border border-neon-purple/40 bg-neon-purple/15 px-4 py-3 animate-fade-up"
            role="status"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-neon-deep text-white animate-check-pop shadow-glow-sm">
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
              <p className="font-display font-bold text-neon-pink">
                Payment Successful ✅
              </p>
              {paymentId ? (
                <p className="text-xs text-white/55">ID: {paymentId}</p>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#5c1a2a] px-5 py-3.5 text-base font-bold text-white transition hover:bg-[#7a2438] disabled:cursor-not-allowed disabled:opacity-50"
              onClick={handlePay}
              disabled={
                isPaying ||
                paymentPhase === "awaiting" ||
                usernameTaken ||
                usernameChecking
              }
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
                  className="w-full text-center text-sm font-medium text-white/50 underline-offset-2 hover:underline"
                  onClick={handleResetPayment}
                >
                  Reset payment
                </button>
              </div>
            ) : null}
          </>
        )}

        {!paymentConfirmed ? (
          <p className="mt-4 text-sm font-medium text-white/55">
            Please complete the payment to submit the form.
          </p>
        ) : null}
      </section>

      <section className="glass-card">
        {submitError ? (
          <p className="mb-4 text-sm font-medium text-coral-500" role="alert">
            {submitError}
          </p>
        ) : null}

        <button
          type="submit"
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-neon-deep px-5 py-3.5 text-base font-bold text-white shadow-glow-sm transition hover:bg-neon-violet disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-white/40 disabled:shadow-none"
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
          <p className="mt-3 text-center text-xs text-white/40">
            Submit stays disabled until Razorpay confirms payment.
          </p>
        ) : null}
      </section>
    </form>
  );
}
