import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  getParticipantEmailTemplate,
  updateParticipantEmailTemplate,
  type ParticipantEmailTemplate,
} from "@/lib/email-template-store";

export async function GET(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const template = await getParticipantEmailTemplate();
  return NextResponse.json({ ok: true, template });
}

export async function PUT(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as Partial<ParticipantEmailTemplate>;
    if (body.subject !== undefined && !String(body.subject).trim()) {
      return NextResponse.json(
        { ok: false, error: "Subject is required" },
        { status: 400 }
      );
    }
    if (
      body.thankYouMessage !== undefined &&
      String(body.thankYouMessage).trim().length < 5
    ) {
      return NextResponse.json(
        { ok: false, error: "Thank-you message is too short" },
        { status: 400 }
      );
    }

    const template = await updateParticipantEmailTemplate({
      subject: body.subject,
      thankYouMessage: body.thankYouMessage,
      showPaymentReceipt: body.showPaymentReceipt,
      receiptTitle: body.receiptTitle,
      whatsappUrl: body.whatsappUrl,
      whatsappLabel: body.whatsappLabel,
      extraLinkUrl: body.extraLinkUrl,
      extraLinkLabel: body.extraLinkLabel,
      footerText: body.footerText,
      imageUrl: body.imageUrl,
      fileUrl: body.fileUrl,
      fileName: body.fileName,
    });

    return NextResponse.json({ ok: true, template });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Save failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
