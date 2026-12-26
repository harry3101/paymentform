import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { ensurePaidParticipantId, listPaymentOrders } from "@/lib/payment-store";
import {
  getWorkshopMeetingSettings,
  listWorkshopMailStatuses,
  updateWorkshopMeetingSettings,
  type WorkshopMeetingSettings,
} from "@/lib/workshop-meeting-store";

export const runtime = "nodejs";

function isValidHttpUrlOrEmpty(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true;
  return /^https?:\/\//i.test(s);
}

export async function GET(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const [settings, initialPaid, statuses] = await Promise.all([
      getWorkshopMeetingSettings(),
      listPaymentOrders({ status: "paid" }),
      listWorkshopMailStatuses(),
    ]);

    // Ensure every paid row has a participantId ready for the workshop invite
    const missing = initialPaid.filter((p) => !p.participantId);
    let paidOrders = initialPaid;
    if (missing.length) {
      await Promise.all(
        missing.map((p) => ensurePaidParticipantId(p.orderId))
      );
      paidOrders = await listPaymentOrders({ status: "paid" });
    }

    const statusByOrder = new Map(statuses.map((s) => [s.orderId, s]));

    const participants = paidOrders.map((p) => {
      const st = statusByOrder.get(p.orderId);
      return {
        orderId: p.orderId,
        participantId: p.participantId || "",
        fullName: p.student.fullName,
        username: p.student.username || "",
        email: p.student.email,
        college: p.student.college,
        courseYear: p.student.courseYear,
        sent: st?.sent === true,
        sentAt: st?.sentAt || null,
        lastError: st?.lastError || null,
      };
    });

    const sentCount = participants.filter((p) => p.sent).length;

    return NextResponse.json({
      ok: true,
      settings,
      participants,
      summary: {
        totalPaid: participants.length,
        sent: sentCount,
        pending: participants.length - sentCount,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Could not load workshop meeting data";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as
      | Partial<WorkshopMeetingSettings>
      | null;

    if (!body) {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    if (body.subject !== undefined && !String(body.subject).trim()) {
      return NextResponse.json(
        { ok: false, error: "Subject is required" },
        { status: 400 }
      );
    }
    if (
      body.bodyMessage !== undefined &&
      String(body.bodyMessage).trim().length < 5
    ) {
      return NextResponse.json(
        { ok: false, error: "Message body is too short" },
        { status: 400 }
      );
    }
    if (
      body.meetingLink !== undefined &&
      !isValidHttpUrlOrEmpty(body.meetingLink)
    ) {
      return NextResponse.json(
        { ok: false, error: "Meeting link must start with http:// or https://" },
        { status: 400 }
      );
    }

    const updated = await updateWorkshopMeetingSettings({
      subject: body.subject,
      bodyMessage: body.bodyMessage,
      meetingLink: body.meetingLink,
      meetingPassword: body.meetingPassword,
      timings: body.timings,
      platform: body.platform,
      footerText: body.footerText,
    });

    return NextResponse.json({ ok: true, settings: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Save failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
