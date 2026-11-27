"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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

type PaymentPhase =
  | "idle"
  | "awaiting"
  | "verifying"
  | "on_hold"
  | "success"
  | "cancelled"
  | "error";

type GatewayInfo = {
  gateway: "mohur" | "none";
  testMode: boolean;
};

export default function StudentParticipationForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [paymentPhase, setPaymentPhase] = useState<PaymentPhase>("idle");
  const [paymentRef, setPaymentRef] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [livemode, setLivemode] = useState(true);
  const [isPaying, setIsPaying] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);
  const [gateway, setGateway] = useState<GatewayInfo | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const amountLabel = useMemo(
    () => formatAmountINR(PAYMENT_CONFIG.AMOUNT),
    []
  );

  const paymentConfirmed = paymentPhase === "success";

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const markPaymentSuccess = useCallback(
    (ref: string, id?: string | null) => {
      stopPolling();
      setPaymentRef(ref);
      if (id) setPaymentId(id);
      setPaymentPhase("success");
      setIsPaying(false);
      sessionStorage.setItem(
        PAYMENT_SESSION_KEY,
        JSON.stringify({
          paymentRef: ref,
          paymentId: id ?? null,
          status: "paid",
          at: Date.now(),
        })
      );
    },
    [stopPolling]
  );

  const pollStatus = useCallback(
    async (ref: string) => {
      try {
        const res = await fetch(
          `/api/payment/status?ref=${encodeURIComponent(ref)}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!data.ok) return;

        setPaymentId(data.paymentId ?? null);

        if (data.paid || data.status === "paid") {
          markPaymentSuccess(data.reference || ref, data.paymentId);
          return;
        }

        if (data.status === "verifying") setPaymentPhase("verifying");
        else if (data.status === "on_hold") setPaymentPhase("on_hold");
        else if (data.status === "declined" || data.status === "expired") {
          setPaymentPhase("cancelled");
          stopPolling();
        } else {
          setPaymentPhase("awaiting");
        }
      } catch {
        /* keep polling */
      }
    },
    [markPaymentSuccess, stopPolling]
  );

  const startPolling = useCallback(
    (ref: string) => {
      stopPolling();
      void pollStatus(ref);
      pollRef.current = setInterval(() => void pollStatus(ref), 3000);
    },
    [pollStatus, stopPolling]
  );

  useEffect(() => {
    fetch("/api/payment/config")
      .then((r) => r.json())
      .then((data) => {
        if (data.ok) {
          setGateway({
            gateway: data.gateway,
            testMode: Boolean(data.testMode),
          });
        }
      })
      .catch(() => setGateway({ gateway: "none", testMode: false }));

    return () => stopPolling();
  }, [stopPolling]);

  // Handle Mohur redirect / restore session
  useEffect(() => {
    const statusParam = searchParams.get("payment");
    const refParam = searchParams.get("ref");
    const paymentIdParam = searchParams.get("payment_id");

    if (statusParam === "return" || paymentIdParam || statusParam === "success") {
      const ref = refParam || paymentIdParam;
      if (ref) {
        setPaymentRef(ref);
        if (paymentIdParam) setPaymentId(paymentIdParam);
        setPaymentPhase("verifying");
        startPolling(ref);
      }
      router.replace("/", { scroll: false });
      return;
    }

    if (statusParam === "cancelled" || statusParam === "failed") {
      setPaymentPhase("cancelled");
      setIsPaying(false);
      router.replace("/", { scroll: false });
      return;
    }

    try {
      const raw = sessionStorage.getItem(PAYMENT_SESSION_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as {
        paymentRef?: string;
        paymentId?: string;
        status?: string;
      };
      if (data.paymentRef) setPaymentRef(data.paymentRef);
      if (data.paymentId) setPaymentId(data.paymentId);
      if (data.status === "paid") {
        setPaymentPhase("success");
      } else if (data.paymentRef && data.status === "awaiting") {
        setPaymentPhase("awaiting");
        startPolling(data.paymentRef);
      }
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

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
        setPayError(data.error || "Could not start payment. Try again.");
        setPaymentPhase("error");
        setIsPaying(false);
        return;
      }

      setPaymentRef(data.reference);
      setPaymentId(data.paymentId);
      setCheckoutUrl(data.checkoutUrl);
      setLivemode(Boolean(data.livemode));
      setPaymentPhase("awaiting");

      sessionStorage.setItem(
        PAYMENT_SESSION_KEY,
        JSON.stringify({
          paymentRef: data.reference,
          paymentId: data.paymentId,
          status: "awaiting",
          at: Date.now(),
        })
      );

      startPolling(data.reference);

      /*
       * Prefer Mohur checkout (QR + “I have paid” + bank confirm).
       * On phones, also try upi_intent so the UPI app opens immediately.
       */
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (isMobile && data.upiIntent) {
        window.location.href = data.upiIntent;
        // Also keep checkout available when they return
        window.setTimeout(() => {
          if (data.checkoutUrl) setCheckoutUrl(data.checkoutUrl);
          setIsPaying(false);
        }, 1200);
      } else if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        setIsPaying(false);
      }
    } catch {
      setPayError("Network error while starting payment.");
      setPaymentPhase("error");
      setIsPaying(false);
    }
  }

  async function handleSimulateTestPaid() {
    if (!paymentRef && !paymentId) return;
    setIsSimulating(true);
    setPayError(null);
    try {
      const res = await fetch("/api/payment/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ref: paymentRef || paymentId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setPayError(data.error || "Simulate failed");
        return;
      }
      markPaymentSuccess(paymentRef || data.paymentId, data.paymentId);
    } catch {
      setPayError("Could not simulate payment");
    } finally {
      setIsSimulating(false);
    }
  }

  function handleResetPayment() {
    stopPolling();
    setPaymentPhase("idle");
    setPaymentRef(null);
    setPaymentId(null);
    setCheckoutUrl(null);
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
        paymentRef: paymentRef || paymentId,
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
          {paymentRef ? (
            <>
              {" "}
              Payment ref: <span className="font-semibold">{paymentRef}</span>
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

  const awaitingStatuses =
    paymentPhase === "awaiting" ||
    paymentPhase === "verifying" ||
    paymentPhase === "on_hold";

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
              Pay via Mohur UPI gateway (0% fee)
            </p>
          </div>
          <p className="font-display text-3xl font-extrabold tracking-tight text-ink-900">
            {amountLabel}
          </p>
        </div>

        <p className="mt-4 rounded-xl bg-ink-50/80 px-3 py-2 text-xs text-ink-700/70">
          Settles to:{" "}
          <span className="font-semibold text-ink-800">
            {PAYMENT_CONFIG.UPI_ID}
          </span>
          {gateway?.testMode ? (
            <span className="ml-2 rounded-md bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
              TEST MODE
            </span>
          ) : null}
        </p>

        {gateway?.gateway === "none" ? (
          <p className="mt-4 rounded-xl border border-coral-500/30 bg-coral-500/5 px-3 py-2 text-sm text-coral-600">
            Mohur is not configured. Add <code className="font-mono">MOHUR_API_KEY</code>{" "}
            in <code className="font-mono">.env</code> (see README).
          </p>
        ) : null}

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
              {paymentRef ? (
                <p className="text-xs text-ink-700/70">Ref: {paymentRef}</p>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              className="btn-primary mt-5"
              onClick={handlePay}
              disabled={
                isPaying ||
                awaitingStatuses ||
                gateway?.gateway === "none"
              }
            >
              {isPaying ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Starting payment…
                </>
              ) : awaitingStatuses ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  Waiting for confirmation…
                </>
              ) : (
                <>Pay {amountLabel} with UPI</>
              )}
            </button>

            {payError ? (
              <p className="mt-3 text-sm font-medium text-coral-600" role="alert">
                {payError}
              </p>
            ) : null}

            {awaitingStatuses || paymentPhase === "cancelled" || paymentPhase === "error" ? (
              <div className="mt-4 space-y-3 animate-fade-up">
                {paymentPhase === "cancelled" ? (
                  <p className="text-sm font-medium text-coral-600">
                    Payment was not completed. Please try again.
                  </p>
                ) : paymentPhase === "verifying" ? (
                  <p className="text-sm text-ink-700/80">
                    Waiting for bank confirmation via Mohur…
                  </p>
                ) : paymentPhase === "on_hold" ? (
                  <p className="text-sm text-ink-700/80">
                    Payment is on hold (bank alert pending). Stay on this page —
                    it will unlock when Mohur confirms.
                  </p>
                ) : paymentPhase === "awaiting" ? (
                  <p className="text-sm text-ink-700/80">
                    Complete UPI payment, then return here. Status updates
                    automatically.
                  </p>
                ) : null}

                {checkoutUrl ? (
                  <a href={checkoutUrl} className="btn-secondary">
                    Open Mohur checkout / QR
                  </a>
                ) : null}

                {/* Official Mohur test simulate — only with mhr_test_ keys */}
                {(gateway?.testMode || livemode === false) &&
                (paymentRef || paymentId) ? (
                  <button
                    type="button"
                    className="btn-secondary border-dashed text-mint-600"
                    onClick={handleSimulateTestPaid}
                    disabled={isSimulating}
                  >
                    {isSimulating
                      ? "Simulating…"
                      : "Mark paid (Mohur test mode)"}
                  </button>
                ) : null}

                <button
                  type="button"
                  className="w-full text-center text-sm font-medium text-ink-700/60 underline-offset-2 hover:underline"
                  onClick={handleResetPayment}
                >
                  Cancel / try again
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
            Submit stays disabled until Mohur confirms payment.
          </p>
        ) : null}
      </section>
    </form>
  );
}
