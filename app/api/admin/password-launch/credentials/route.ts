import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  decryptCredential,
  encryptCredential,
  generateStrongPassword,
} from "@/lib/credential-crypto";
import {
  clearParticipantCredential,
  getPasswordLaunchSettings,
  getParticipantCredential,
  listParticipantCredentials,
  upsertParticipantCredential,
} from "@/lib/password-launch-store";
import { getPaymentByOrderId, listPaymentOrders } from "@/lib/payment-store";
import { securityLog } from "@/lib/security/redact";

export const runtime = "nodejs";

/**
 * POST /api/admin/password-launch/credentials
 * Actions: generate_one | generate_missing | generate_all | set_one | reveal_one
 * Note: NEVER sends any emails.
 */
export async function POST(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      action?: string;
      orderId?: string;
      password?: string;
    } | null;

    const action = String(body?.action || "").trim();
    const orderId = String(body?.orderId || "").trim();
    const settings = await getPasswordLaunchSettings();

    if (action === "generate_one") {
      if (!orderId) {
        return NextResponse.json(
          { ok: false, error: "orderId is required" },
          { status: 400 }
        );
      }
      const order = await getPaymentByOrderId(orderId);
      if (!order || order.status !== "paid") {
        return NextResponse.json(
          { ok: false, error: "Paid participant not found" },
          { status: 404 }
        );
      }
      const generated = generateStrongPassword({
        length: settings.passwordLength,
        includeSymbols: settings.includeSymbols,
      });
      const encrypted = encryptCredential(generated);
      const now = new Date().toISOString();
      await upsertParticipantCredential(orderId, {
        passwordEncrypted: encrypted,
        passwordLength: generated.length,
        passwordUpdatedAt: now,
      });
      securityLog("info", "ADMIN_PWD_GENERATED_ONE", { orderId });
      return NextResponse.json({
        ok: true,
        orderId,
        passwordLength: generated.length,
        passwordUpdatedAt: now,
        password: generated,
      });
    }

    if (action === "set_one") {
      if (!orderId) {
        return NextResponse.json(
          { ok: false, error: "orderId is required" },
          { status: 400 }
        );
      }
      const manual = String(body?.password || "");
      if (manual.length < 6 || manual.length > 64) {
        return NextResponse.json(
          { ok: false, error: "Password must be between 6 and 64 characters" },
          { status: 400 }
        );
      }
      const order = await getPaymentByOrderId(orderId);
      if (!order || order.status !== "paid") {
        return NextResponse.json(
          { ok: false, error: "Paid participant not found" },
          { status: 404 }
        );
      }
      const encrypted = encryptCredential(manual);
      const now = new Date().toISOString();
      await upsertParticipantCredential(orderId, {
        passwordEncrypted: encrypted,
        passwordLength: manual.length,
        passwordUpdatedAt: now,
      });
      securityLog("info", "ADMIN_PWD_SET_ONE", { orderId });
      return NextResponse.json({
        ok: true,
        orderId,
        passwordLength: manual.length,
        passwordUpdatedAt: now,
      });
    }

    if (action === "reveal_one") {
      if (!orderId) {
        return NextResponse.json(
          { ok: false, error: "orderId is required" },
          { status: 400 }
        );
      }
      const cred = await getParticipantCredential(orderId);
      if (!cred?.passwordEncrypted) {
        return NextResponse.json(
          { ok: false, error: "No password configured for participant" },
          { status: 404 }
        );
      }
      const plain = decryptCredential(cred.passwordEncrypted);
      return NextResponse.json({ ok: true, orderId, password: plain });
    }

    if (action === "generate_missing" || action === "generate_all") {
      const [paidOrders, creds] = await Promise.all([
        listPaymentOrders({ status: "paid" }),
        listParticipantCredentials(),
      ]);
      const credByOrder = new Map(creds.map((c) => [c.orderId, c]));
      const now = new Date().toISOString();
      let updatedCount = 0;

      for (const order of paidOrders) {
        const existing = credByOrder.get(order.orderId);
        if (action === "generate_missing" && existing?.passwordEncrypted) {
          continue;
        }
        const generated = generateStrongPassword({
          length: settings.passwordLength,
          includeSymbols: settings.includeSymbols,
        });
        await upsertParticipantCredential(order.orderId, {
          passwordEncrypted: encryptCredential(generated),
          passwordLength: generated.length,
          passwordUpdatedAt: now,
        });
        updatedCount++;
      }

      securityLog("info", "ADMIN_PWD_GENERATED_BULK", {
        action,
        updatedCount,
      });
      return NextResponse.json({ ok: true, action, updatedCount });
    }

    return NextResponse.json(
      { ok: false, error: "Unknown action" },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Credential action failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const orderId = (searchParams.get("orderId") || "").trim();
    if (!orderId) {
      return NextResponse.json(
        { ok: false, error: "orderId is required" },
        { status: 400 }
      );
    }
    await clearParticipantCredential(orderId);
    securityLog("info", "ADMIN_PWD_CLEARED", { orderId });
    return NextResponse.json({ ok: true, orderId, cleared: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not clear password";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
