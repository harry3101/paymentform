import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  decryptCredential,
  encryptCredential,
  generateStrongPassword,
} from "@/lib/credential-crypto";
import {
  getPasswordLaunchSettings,
  listParticipantCredentials,
  upsertParticipantCredential,
} from "@/lib/password-launch-store";
import { listPaymentOrders } from "@/lib/payment-store";
import { toCsvRow } from "@/lib/security/csv";
import { securityLog } from "@/lib/security/redact";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * GET /api/admin/password-launch/export?generateMissing=1
 * Exports paid participants' username, email, and password as CSV.
 * Admin-auth protected, never cached, never logs plaintext passwords.
 */
export async function GET(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const generateMissing = searchParams.get("generateMissing") === "1";

    const [settings, paidOrders, creds] = await Promise.all([
      getPasswordLaunchSettings(),
      listPaymentOrders({ status: "paid" }),
      listParticipantCredentials(),
    ]);
    const credByOrder = new Map(creds.map((c) => [c.orderId, c]));

    const header = toCsvRow([
      "username",
      "email",
      "password",
      "fullName",
      "college",
      "mailSent",
      "sentAt",
    ]);

    const rows: string[] = [];
    let generatedCount = 0;

    for (const order of paidOrders) {
      const existing = credByOrder.get(order.orderId);
      let plain = "";

      if (existing?.passwordEncrypted) {
        try {
          plain = decryptCredential(existing.passwordEncrypted);
        } catch {
          plain = "";
        }
      }

      if (!plain && generateMissing) {
        plain = generateStrongPassword({
          length: settings.passwordLength,
          includeSymbols: settings.includeSymbols,
        });
        const now = new Date().toISOString();
        await upsertParticipantCredential(order.orderId, {
          passwordEncrypted: encryptCredential(plain),
          passwordLength: plain.length,
          passwordUpdatedAt: now,
        });
        generatedCount++;
      }

      const username = String(order.student?.username || "").replace(/^@/, "");
      rows.push(
        toCsvRow([
          username,
          order.student?.email || "",
          plain,
          order.student?.fullName || "",
          order.student?.college || "",
          existing?.sent ? "yes" : "no",
          existing?.sentAt || "",
        ])
      );
    }

    const csv = [header, ...rows].join("\n");

    securityLog("warn", "ADMIN_PWD_CSV_EXPORTED", {
      totalRows: paidOrders.length,
      generatedCount,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="participants-credentials.csv"',
        "Cache-Control": "no-store, no-cache, must-revalidate",
        Pragma: "no-cache",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Export failed";
    securityLog("error", "ADMIN_PWD_CSV_EXPORT_FAIL", { err: message });
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
