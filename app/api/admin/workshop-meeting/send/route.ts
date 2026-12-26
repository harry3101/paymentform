import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  ensurePaidParticipantId,
  listPaymentOrders,
  type PaymentOrder,
} from "@/lib/payment-store";
import { securityLog } from "@/lib/security/redact";
import { sendWorkshopMeetingEmail } from "@/lib/workshop-mail";
import {
  getWorkshopMeetingSettings,
  listWorkshopMailStatuses,
  upsertWorkshopMailStatus,
} from "@/lib/workshop-meeting-store";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/admin/workshop-meeting/send
 * Strictly manual — only triggered when admin clicks a send button.
 * Supports: mode="test" | "single" | "bulk"
 */
export async function POST(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized", message: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      mode?: "test" | "single" | "bulk";
      testEmail?: string;
      orderId?: string;
      orderIds?: string[];
      onlyUnsent?: boolean;
      confirmSend?: boolean;
    } | null;

    if (!body || !body.mode) {
      return NextResponse.json(
        { ok: false, error: "INVALID_REQUEST", message: "mode is required" },
        { status: 400 }
      );
    }

    const settings = await getWorkshopMeetingSettings();
    if (!settings.meetingLink || !/^https?:\/\//i.test(settings.meetingLink)) {
      return NextResponse.json(
        {
          ok: false,
          error: "INVALID_MEETING_LINK",
          message: "Please save a valid meeting link (https://...) first.",
        },
        { status: 400 }
      );
    }

    const paidOrders = await listPaymentOrders({ status: "paid" });

    if (body.mode === "test") {
      const testEmail = String(body.testEmail || "").trim().toLowerCase();
      if (!testEmail || !testEmail.includes("@")) {
        return NextResponse.json(
          { ok: false, error: "INVALID_EMAIL", message: "Valid testEmail is required" },
          { status: 400 }
        );
      }

      const matched = paidOrders.find(
        (o) => (o.student?.email || "").trim().toLowerCase() === testEmail
      );
      const order: PaymentOrder = matched
        ? (matched.participantId
            ? matched
            : ((await ensurePaidParticipantId(matched.orderId)) ?? matched))
        : {
            orderId: "test_preview",
            participantId: "TEST-ID-001",
            accessToken: "",
            razorpayOrderId: null,
            amount: 0,
            currency: "INR",
            status: "paid",
            paymentId: null,
            signature: null,
            student: {
              fullName: "Test Participant",
              email: testEmail,
              phone: "",
              college: "",
              courseYear: "",
              notes: "",
            },
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            paidAt: new Date().toISOString(),
          };

      const result = await sendWorkshopMeetingEmail(order, settings, testEmail);
      securityLog("info", "ADMIN_WORKSHOP_TEST_MAIL", { sent: result.sent });
      if (!result.sent) {
        return NextResponse.json(
          { ok: false, error: "MAIL_FAIL", message: result.error || "Test mail failed" },
          { status: 502 }
        );
      }
      return NextResponse.json({
        ok: true,
        sent: true,
        to: testEmail,
        username: order.student.username || "",
        fullName: order.student.fullName,
      });
    }

    if (body.confirmSend !== true) {
      return NextResponse.json(
        {
          ok: false,
          error: "CONFIRM_REQUIRED",
          message: "Explicit confirmSend=true is required to send meeting invitations.",
        },
        { status: 400 }
      );
    }

    const statuses = await listWorkshopMailStatuses();
    const statusByOrder = new Map(statuses.map((s) => [s.orderId, s]));

    let targets = paidOrders;
    if (body.mode === "single") {
      const id = String(body.orderId || "").trim();
      targets = paidOrders.filter((o) => o.orderId === id);
      if (!targets.length) {
        return NextResponse.json(
          { ok: false, error: "NOT_FOUND", message: "Paid participant not found" },
          { status: 404 }
        );
      }
    } else if (Array.isArray(body.orderIds) && body.orderIds.length > 0) {
      const wanted = new Set(body.orderIds.map((id) => String(id).trim()));
      targets = paidOrders.filter((o) => wanted.has(o.orderId));
    } else if (body.onlyUnsent) {
      targets = paidOrders.filter(
        (o) => statusByOrder.get(o.orderId)?.sent !== true
      );
    }

    let sentCount = 0;
    let failedCount = 0;
    const errors: { orderId: string; error: string }[] = [];

    for (const rawOrder of targets) {
      const order = rawOrder.participantId
        ? rawOrder
        : ((await ensurePaidParticipantId(rawOrder.orderId)) ?? rawOrder);

      const result = await sendWorkshopMeetingEmail(order, settings);
      if (result.sent) {
        sentCount++;
        await upsertWorkshopMailStatus(order.orderId, {
          sent: true,
          sentAt: new Date().toISOString(),
          lastError: null,
        });
      } else {
        failedCount++;
        const errText = result.error || "Failed to send";
        errors.push({ orderId: order.orderId, error: errText });
        await upsertWorkshopMailStatus(order.orderId, {
          sent: false,
          lastError: errText,
        });
      }
    }

    securityLog("info", "ADMIN_WORKSHOP_SEND_BATCH", {
      total: targets.length,
      sentCount,
      failedCount,
    });

    return NextResponse.json({
      ok: failedCount === 0 || sentCount > 0,
      total: targets.length,
      sentCount,
      failedCount,
      errors: errors.slice(0, 20),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Send failed";
    securityLog("error", "ADMIN_WORKSHOP_SEND_FAIL", { err: message });
    return NextResponse.json(
      { ok: false, error: "SERVER_ERROR", message },
      { status: 500 }
    );
  }
}
