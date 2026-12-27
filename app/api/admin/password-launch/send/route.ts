import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  decryptCredential,
  encryptCredential,
  generateStrongPassword,
} from "@/lib/credential-crypto";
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
 * Strictly manual (requires confirmSend=true).
 * Respects settings.sendingEnabled === false pause lock.
 * Automatically generates & encrypts a password for any paid participant
 * who does not have one yet so nobody is skipped when admin clicks Send.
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
    if (settings.sendingEnabled === false) {
      return NextResponse.json(
        {
          ok: false,
          error: "SENDING_PAUSED",
          message:
            "Password launch sending is currently paused. Click Enable sending first.",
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
    let generatedCount = 0;
    const errors: { orderId: string; error: string }[] = [];
    const results: {
      orderId: string;
      sent: boolean;
      sentAt: string | null;
      hasPassword: boolean;
      passwordLength: number;
      passwordUpdatedAt: string | null;
      error: string | null;
    }[] = [];

    for (const order of targets) {
      const existingCred = credByOrder.get(order.orderId);
      let plain = "";
      let passwordLength = existingCred?.passwordLength || 0;
      let passwordUpdatedAt = existingCred?.passwordUpdatedAt || null;

      if (existingCred?.passwordEncrypted) {
        try {
          plain = decryptCredential(existingCred.passwordEncrypted);
        } catch {
          plain = "";
        }
      }

      // Auto-generate & persist an encrypted password if missing (ensures nobody is skipped)
      if (!plain) {
        plain = generateStrongPassword({
          length: settings.passwordLength,
          includeSymbols: settings.includeSymbols,
        });
        passwordLength = plain.length;
        passwordUpdatedAt = new Date().toISOString();
        await upsertParticipantCredential(order.orderId, {
          passwordEncrypted: encryptCredential(plain),
          passwordLength,
          passwordUpdatedAt,
        });
        generatedCount++;
      }

      const result = await sendPasswordLaunchEmail(order, settings, plain);
      if (result.sent) {
        sentCount++;
        const sentAt = new Date().toISOString();
        await upsertParticipantCredential(order.orderId, {
          sent: true,
          sentAt,
          lastError: null,
        });
        results.push({
          orderId: order.orderId,
          sent: true,
          sentAt,
          hasPassword: true,
          passwordLength,
          passwordUpdatedAt,
          error: null,
        });
      } else {
        failedCount++;
        const errText = result.error || "Failed to send";
        errors.push({ orderId: order.orderId, error: errText });
        await upsertParticipantCredential(order.orderId, {
          sent: false,
          lastError: errText,
        });
        results.push({
          orderId: order.orderId,
          sent: false,
          sentAt: null,
          hasPassword: true,
          passwordLength,
          passwordUpdatedAt,
          error: errText,
        });
      }
    }

    securityLog("info", "ADMIN_PWD_LAUNCH_SEND_BATCH", {
      total: targets.length,
      sentCount,
      failedCount,
      generatedCount,
    });

    return NextResponse.json({
      ok: failedCount === 0 || sentCount > 0,
      total: targets.length,
      sentCount,
      failedCount,
      generatedCount,
      errors: errors.slice(0, 50),
      results,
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
