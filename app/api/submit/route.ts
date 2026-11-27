import { NextResponse } from "next/server";
import { getMohurPayment, isMohurConfigured } from "@/lib/mohur";
import { getPayment } from "@/lib/paymentStore";

/**
 * Accepts a form submission only after Mohur reports status === "paid".
 * Client also keeps a copy in localStorage.
 */

export async function POST(request: Request) {
  try {
    const body = await request.json();

    if (!body?.fullName || !body?.email || !body?.phone) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields" },
        { status: 400 }
      );
    }

    const paymentRef = String(body.paymentRef ?? "").trim();
    if (!paymentRef) {
      return NextResponse.json(
        { ok: false, error: "Missing payment reference" },
        { status: 400 }
      );
    }

    if (isMohurConfigured()) {
      try {
        const payment = await getMohurPayment(paymentRef);
        if (payment.status !== "paid") {
          return NextResponse.json(
            {
              ok: false,
              error: `Payment not confirmed (status: ${payment.status})`,
            },
            { status: 402 }
          );
        }
      } catch {
        const cached = getPayment(paymentRef);
        if (!cached || cached.status !== "paid") {
          return NextResponse.json(
            { ok: false, error: "Could not verify payment with Mohur" },
            { status: 402 }
          );
        }
      }
    } else if (body.paymentStatus !== "paid") {
      return NextResponse.json(
        { ok: false, error: "Payment not confirmed" },
        { status: 402 }
      );
    }

    console.log("[submission]", {
      id: body.id,
      fullName: body.fullName,
      email: body.email,
      amount: body.amount,
      paymentRef,
      at: body.createdAt,
    });

    return NextResponse.json({
      ok: true,
      message: "Submission received",
      id: body.id,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request body" },
      { status: 400 }
    );
  }
}
