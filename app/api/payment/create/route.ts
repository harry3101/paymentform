import { PAYMENT_CONFIG, REGISTRATION_OPEN } from "@/lib/config";
import { createOrderAccessToken } from "@/lib/order-access";
import {
  ALLOW_MULTIPLE_REGISTRATIONS_PER_EMAIL,
  createLocalOrderId,
  createPendingRegistration,
  findExistingPaidRegistration,
  findPendingByEmailOrPhone,
  isUsernameTaken,
  refreshPendingRegistration,
} from "@/lib/payment-store";
import { quoteAmount } from "@/lib/pricing";
import {
  createRazorpayOrder,
  getRazorpayConfig,
  RazorpayAuthError,
} from "@/lib/razorpay";
import { apiError, apiOk, newRequestId } from "@/lib/security/errors";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { securityLog } from "@/lib/security/redact";
import {
  createPaymentSchema,
  normalizePhoneE164,
  phoneLast10,
  zodFieldErrors,
} from "@/lib/security/validation";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * POST /api/payment/create
 * Creates pending_payment registration + Razorpay order.
 * Does NOT return final participantId. Amount is server-side only.
 */
export async function POST(request: Request) {
  const requestId = newRequestId();

  if (request.headers.get("content-type")?.includes("application/json") !== true) {
    return apiError(415, "INVALID_REQUEST", "Unsupported content type", {
      requestId,
    });
  }

  if (!REGISTRATION_OPEN) {
    return apiError(403, "UNAUTHORIZED", "Registration is closed now", {
      requestId,
    });
  }

  const ip = clientIp(request);
  const rl = rateLimit({
    key: `pay-create:ip:${ip}`,
    limit: 5,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return apiError(429, "RATE_LIMITED", "Too many requests. Try again later.", {
      requestId,
      log: { ip },
    });
  }

  try {
    const { isConfigured } = getRazorpayConfig();
    if (!isConfigured) {
      return apiError(503, "SERVER_ERROR", "Payment unavailable", { requestId });
    }

    const raw = await request.json().catch(() => null);
    if (!raw || typeof raw !== "object") {
      return apiError(400, "INVALID_REQUEST", "Please check your input", {
        requestId,
      });
    }

    const parsed = createPaymentSchema.safeParse(raw);
    if (!parsed.success) {
      return apiError(400, "INVALID_REQUEST", "Please check your input", {
        requestId,
        fields: zodFieldErrors(parsed.error),
      });
    }

    const data = parsed.data;
    const phoneE164 = normalizePhoneE164(data.phone);
    if (!phoneE164) {
      return apiError(400, "INVALID_REQUEST", "Please check your input", {
        requestId,
        field: "phone",
        fields: ["phone"],
      });
    }

    const rlEmail = rateLimit({
      key: `pay-create:email:${data.email}`,
      limit: 5,
      windowMs: 60_000,
    });
    const rlPhone = rateLimit({
      key: `pay-create:phone:${phoneLast10(phoneE164) || phoneE164}`,
      limit: 5,
      windowMs: 60_000,
    });
    if (!rlEmail.allowed || !rlPhone.allowed) {
      return apiError(429, "RATE_LIMITED", "Too many requests. Try again later.", {
        requestId,
      });
    }

    if (!ALLOW_MULTIPLE_REGISTRATIONS_PER_EMAIL) {
      const existingPaid = await findExistingPaidRegistration({
        email: data.email,
        phone: phoneE164,
      });
      if (existingPaid) {
        const paidLast10 =
          existingPaid.student.phoneLast10 ||
          phoneLast10(existingPaid.student.phone);
        const sameEmail = existingPaid.student.email === data.email;
        const samePhone =
          Boolean(paidLast10) &&
          paidLast10 === (phoneLast10(phoneE164) || phoneLast10(data.phone));
        return apiError(409, "CONFLICT", "Already registered", {
          requestId,
          field: sameEmail ? "email" : samePhone ? "phone" : "email",
          extra: { code: "ALREADY_REGISTERED" },
        });
      }
    }

    const pending = await findPendingByEmailOrPhone({
      email: data.email,
      phone: phoneE164,
    });

    if (await isUsernameTaken(data.username, pending?.orderId)) {
      return apiError(409, "CONFLICT", "Username already taken", {
        requestId,
        field: "username",
        extra: { code: "USERNAME_TAKEN" },
      });
    }

    let quote;
    try {
      quote = await quoteAmount(data.couponCode || null);
    } catch {
      return apiError(400, "INVALID_REQUEST", "Please check your input", {
        requestId,
        field: "couponCode",
        fields: ["couponCode"],
      });
    }

    const last10 = phoneLast10(phoneE164) || phoneLast10(data.phone);
    if (!last10) {
      return apiError(400, "INVALID_REQUEST", "Please check your input", {
        requestId,
        field: "phone",
        fields: ["phone"],
      });
    }

    const student = {
      fullName: data.fullName,
      username: data.username,
      email: data.email,
      phone: phoneE164,
      phoneLast10: last10,
      college: data.college,
      courseYear: data.courseYear,
      notes: data.notes || "",
    };

    const orderId = pending?.orderId || createLocalOrderId();
    const accessToken = createOrderAccessToken(orderId);

    const rzpOrder = await createRazorpayOrder({
      receipt: orderId,
      amountInr: quote.discountedAmount,
      notes: {
        orderId,
        // Minimal non-PII note keys only
        username: data.username,
      },
    });

    try {
      if (pending) {
        await refreshPendingRegistration(orderId, {
          razorpayOrderId: rzpOrder.id,
          amount: quote.discountedAmount,
          currency: PAYMENT_CONFIG.CURRENCY,
          accessToken,
          student,
          couponCode: quote.couponCode,
          discountPercent: quote.discountPercent,
          originalAmount: quote.originalAmount,
        });
      } else {
        await createPendingRegistration({
          orderId,
          accessToken,
          razorpayOrderId: rzpOrder.id,
          amount: quote.discountedAmount,
          currency: PAYMENT_CONFIG.CURRENCY,
          student,
          couponCode: quote.couponCode,
          discountPercent: quote.discountPercent,
          originalAmount: quote.originalAmount,
        });
      }
    } catch (err) {
      const code = (err as { code?: number })?.code;
      if (code === 11000) {
        const key = (err as { keyPattern?: Record<string, unknown> })
          ?.keyPattern;
        const keyStr = key ? Object.keys(key).join(",") : "";
        // Only treat paid email/phone unique hits as "already registered"
        if (
          keyStr.includes("student.email") ||
          keyStr.includes("student.phone") ||
          keyStr.includes("phoneLast10")
        ) {
          return apiError(409, "CONFLICT", "Already registered", {
            requestId,
            extra: { code: "ALREADY_REGISTERED" },
            log: { dup: true, key: keyStr },
          });
        }
        securityLog("error", "PENDING_UNIQUE_CONFLICT", {
          requestId,
          key: keyStr,
        });
        return apiError(500, "SERVER_ERROR", "Something went wrong", {
          requestId,
          log: { dupKey: keyStr || "unknown" },
        });
      }
      throw err;
    }

    securityLog("info", "PENDING_CREATED", { requestId, orderId });

    // Opaque pending reference only — no participantId before payment
    return apiOk(
      {
        pendingRef: orderId,
        pendingToken: accessToken,
        order_id: rzpOrder.id,
        razorpayOrderId: rzpOrder.id,
        amount: rzpOrder.amount,
        amountInr: quote.discountedAmount,
        currency: rzpOrder.currency,
        originalAmount: quote.originalAmount,
        discountPercent: quote.discountPercent,
        couponApplied: Boolean(quote.couponCode),
        key_id:
          process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID,
        student: {
          fullName: student.fullName,
          email: student.email,
          phone: student.phone,
        },
      },
      200,
      requestId
    );
  } catch (err) {
    if (err instanceof RazorpayAuthError) {
      return apiError(503, "SERVER_ERROR", "Payment unavailable", {
        requestId,
        log: { auth: true },
      });
    }
    securityLog("error", "PAYMENT_CREATE_FAIL", {
      requestId,
      err: err instanceof Error ? err.message : "unknown",
    });
    return apiError(500, "SERVER_ERROR", "Something went wrong", { requestId });
  }
}
