import { NextResponse } from "next/server";
import { PAYMENT_CONFIG } from "@/lib/config";
import { createOrderAccessToken } from "@/lib/order-access";
import {
  createLocalOrderId,
  createPaymentOrder,
  findExistingPaidRegistration,
  isUsernameTaken,
} from "@/lib/payment-store";
import { quoteAmount } from "@/lib/pricing";
import {
  createRazorpayOrder,
  getRazorpayConfig,
  RazorpayAuthError,
} from "@/lib/razorpay";
import { isValidIndianPhone, normalizeIndianPhone } from "@/lib/upi";

/**
 * Student-form create order.
 * Amount is ALWAYS server-side (base + optional coupon from admin banners).
 */
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { isConfigured } = getRazorpayConfig();
    if (!isConfigured) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env",
        },
        { status: 401 }
      );
    }

    const body = await request.json();
    const fullName = String(body.fullName ?? "").trim();
    const username = String(body.username ?? "")
      .trim()
      .replace(/^@/, "")
      .toLowerCase();
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim();
    const college = String(body.college ?? "").trim();
    const courseYear = String(body.courseYear ?? "").trim();
    const notes = String(body.notes ?? "").trim();
    const couponCode = String(body.couponCode ?? "").trim();

    if (!fullName || !username || !email || !phone || !college || !courseYear) {
      return NextResponse.json(
        { ok: false, error: "Missing required student fields" },
        { status: 400 }
      );
    }

    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Username must be 3–24 characters (letters, numbers, underscore)",
        },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Invalid email" },
        { status: 400 }
      );
    }

    if (!isValidIndianPhone(phone)) {
      return NextResponse.json(
        { ok: false, error: "Invalid Indian phone number" },
        { status: 400 }
      );
    }

    const normalizedPhone = normalizeIndianPhone(phone);

    if (await isUsernameTaken(username)) {
      return NextResponse.json(
        {
          ok: false,
          code: "USERNAME_TAKEN",
          field: "username",
          error: "Username already taken. Please choose another.",
        },
        { status: 409 }
      );
    }

    const existingPaid = await findExistingPaidRegistration({
      email,
      phone: normalizedPhone,
    });
    if (existingPaid) {
      const byEmail = existingPaid.student.email === email;
      return NextResponse.json(
        {
          ok: false,
          code: "ALREADY_REGISTERED",
          field: byEmail ? "email" : "phone",
          error:
            "Already registered. Payment for this email/phone was completed earlier. You cannot pay again.",
          participantId: existingPaid.participantId,
        },
        { status: 409 }
      );
    }

    let quote;
    try {
      quote = await quoteAmount(couponCode || null);
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid or expired coupon" },
        { status: 400 }
      );
    }

    const orderId = createLocalOrderId();
    const accessToken = createOrderAccessToken(orderId);

    const rzpOrder = await createRazorpayOrder({
      receipt: orderId,
      amountInr: quote.discountedAmount,
      notes: {
        orderId,
        fullName,
        username,
        email,
        phone: normalizedPhone,
        college,
        coupon: quote.couponCode || "",
        discountPercent: String(quote.discountPercent || 0),
      },
    });

    const now = new Date().toISOString();
    const record = await createPaymentOrder({
      orderId,
      accessToken,
      razorpayOrderId: rzpOrder.id,
      amount: quote.discountedAmount,
      originalAmount: quote.originalAmount,
      currency: PAYMENT_CONFIG.CURRENCY,
      status: "created",
      paymentId: null,
      signature: null,
      student: {
        fullName,
        username,
        email,
        phone: normalizedPhone,
        college,
        courseYear,
        notes,
      },
      couponCode: quote.couponCode,
      discountPercent: quote.discountPercent,
      submitted: false,
      createdAt: now,
      updatedAt: now,
      paidAt: null,
    });

    return NextResponse.json({
      ok: true,
      orderId,
      participantId: record.participantId,
      accessToken,
      order_id: rzpOrder.id,
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      amountInr: quote.discountedAmount,
      currency: rzpOrder.currency,
      originalAmount: quote.originalAmount,
      discountPercent: quote.discountPercent,
      couponCode: quote.couponCode,
      key_id:
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        process.env.RAZORPAY_KEY_ID,
      student: { fullName, email, phone: normalizedPhone },
    });
  } catch (err) {
    if (err instanceof RazorpayAuthError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 401 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Failed to create payment";
    console.error("[payment/create]", message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
