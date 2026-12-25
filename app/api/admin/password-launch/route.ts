import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  getPasswordLaunchSettings,
  listParticipantCredentials,
  updatePasswordLaunchSettings,
  type PasswordLaunchSettings,
} from "@/lib/password-launch-store";
import { listPaymentOrders } from "@/lib/payment-store";
import { securityLog } from "@/lib/security/redact";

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
    const [settings, paidOrders, creds] = await Promise.all([
      getPasswordLaunchSettings(),
      listPaymentOrders({ status: "paid" }),
      listParticipantCredentials(),
    ]);

    const credByOrder = new Map(creds.map((c) => [c.orderId, c]));

    // Never return plaintext or encrypted password blobs in the list GET
    const participants = paidOrders.map((p) => {
      const cred = credByOrder.get(p.orderId);
      return {
        orderId: p.orderId,
        fullName: p.student.fullName,
        username: p.student.username || "",
        email: p.student.email,
        college: p.student.college,
        courseYear: p.student.courseYear,
        hasPassword: Boolean(cred?.passwordEncrypted),
        passwordLength: cred?.passwordLength || 0,
        passwordUpdatedAt: cred?.passwordUpdatedAt || null,
        sent: cred?.sent === true,
        sentAt: cred?.sentAt || null,
        lastError: cred?.lastError || null,
      };
    });

    const withPassword = participants.filter((p) => p.hasPassword).length;
    const sentCount = participants.filter((p) => p.sent).length;

    return NextResponse.json({
      ok: true,
      settings,
      participants,
      summary: {
        totalPaid: participants.length,
        withPassword,
        missingPassword: participants.length - withPassword,
        sent: sentCount,
        pending: participants.length - sentCount,
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Could not load password launch data";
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
      | Partial<PasswordLaunchSettings>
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
    if (body.loginUrl !== undefined && !isValidHttpUrlOrEmpty(body.loginUrl)) {
      return NextResponse.json(
        { ok: false, error: "Login URL must start with http:// or https://" },
        { status: 400 }
      );
    }

    const patch: Partial<PasswordLaunchSettings> = {};
    if (typeof body.sendingEnabled === "boolean") {
      patch.sendingEnabled = body.sendingEnabled;
    }
    if (body.subject !== undefined) patch.subject = body.subject;
    if (body.bodyMessage !== undefined) patch.bodyMessage = body.bodyMessage;
    if (body.loginUrl !== undefined) patch.loginUrl = body.loginUrl;
    if (body.footerText !== undefined) patch.footerText = body.footerText;
    if (body.passwordLength !== undefined) {
      patch.passwordLength = body.passwordLength;
    }
    if (typeof body.includeSymbols === "boolean") {
      patch.includeSymbols = body.includeSymbols;
    }

    const updated = await updatePasswordLaunchSettings(patch);

    if (typeof body.sendingEnabled === "boolean") {
      securityLog("warn", "ADMIN_PWD_LAUNCH_SENDING_TOGGLED", {
        sendingEnabled: updated.sendingEnabled,
      });
    }

    return NextResponse.json({ ok: true, settings: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Save failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
