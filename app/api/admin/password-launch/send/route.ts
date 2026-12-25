import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { decryptCredential } from "@/lib/credential-crypto";
import { sendPasswordLaunchEmail } from "@/lib/launch-mail";
import {
  getPasswordLaunchSettings,
  listParticipantCredentials,
  upsertParticipantCredential,
} from "@/lib/password-launch-store";
import { listPaymentOrders } from "@/lib/payment-store";
import { securityLog } from "@/lib/security/redact";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * POST /api/admin/password-launch/send
 * Hard-blocked whenever password_launch settings.sendingEnabled !== true.
 */
export async function POST(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized", message: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const settings = await getPasswordLaunchSettings();
    if (settings.sendingEnabled !== true) {
      return NextResponse.json(
        {
          ok: false,
          error: "SENDING_PAUSED",
          message:
            "Password launch sending is currently paused. No emails were sent.",
        },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      mode?: "single" | "bulk";
      orderId?: string;
      orderIds?: string[];
      onlyUnsent?: boolean;
      confirmSend?: boolean;
    } | null;

    if (!body || body.confirmSend !== true) {
      return NextResponse.json(
        {
          ok: false,
          error: "CONFIRM_REQUIRED",
          message: "Explicit confirmSend=true is required to send passwords.",
        },
        { status: 400 }
      );
    }

    const [paidOrders, creds] = await Promise.all([
      listPaymentOrders({ status: "paid" }),
      listParticipantCredentials(),
    ]);
    const credByOrder = new Map(creds.map((c) => [c.orderId, c]));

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
        (o) => credByOrder.get(o.orderId)?.sent !== true
      );
    }

    let sentCount = 0;
    let failedCount = 0;
    const errors: { orderId: string; error: string }[] = [];

    for (const order of targets) {
      const cred = credByOrder.get(order.orderId);
      if (!cred?.passwordEncrypted) {
        failedCount++;
        const errText = "No password set";
        errors.push({ orderId: order.orderId, error: errText });
        await upsertParticipantCredential(order.orderId, {
          sent: false,
          lastError: errText,
        });
        continue;
      }

      let plain: string;
      try {
        plain = decryptCredential(cred.passwordEncrypted);
      } catch {
        failedCount++;
        const errText = "Could not decrypt password";
        errors.push({ orderId: order.orderId, error: errText });
        await upsertParticipantCredential(order.orderId, {
          sent: false,
          lastError: errText,
        });
        continue;
      }

      const result = await sendPasswordLaunchEmail(order, settings, plain);
      if (result.sent) {
        sentCount++;
        await upsertParticipantCredential(order.orderId, {
          sent: true,
          sentAt: new Date().toISOString(),
          lastError: null,
        });
      } else {
        failedCount++;
        const errText = result.error || "Failed to send";
        errors.push({ orderId: order.orderId, error: errText });
        await upsertParticipantCredential(order.orderId, {
          sent: false,
          lastError: errText,
        });
      }
    }

    securityLog("info", "ADMIN_PWD_LAUNCH_SEND_BATCH", {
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
    securityLog("error", "ADMIN_PWD_LAUNCH_SEND_FAIL", { err: message });
    return NextResponse.json(
      { ok: false, error: "SERVER_ERROR", message },
      { status: 500 }
    );
  }
}
