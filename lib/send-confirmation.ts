import {
  isMailConfigured,
  sendParticipantConfirmationEmail,
} from "./mail";
import {
  claimConfirmationEmailSend,
  clearConfirmationEmailFlags,
  ensurePaidParticipantId,
  markConfirmationEmailResult,
  type PaymentOrder,
} from "./payment-store";
import { securityLog } from "./security/redact";

/**
 * Ensure participantId exists, then send confirmation once (shared by
 * verify / submit / webhook). Retries if a previous attempt failed or the
 * claim went stale. Pass `force: true` for admin manual resend.
 */
export async function sendConfirmationForPaidOrder(
  order: PaymentOrder,
  meta?: { requestId?: string; source?: string; force?: boolean }
): Promise<{
  sent: boolean;
  skipped?: boolean;
  error?: string;
  order: PaymentOrder;
}> {
  if (meta?.force) {
    await clearConfirmationEmailFlags(order.orderId);
  }

  const ensured = (await ensurePaidParticipantId(order.orderId)) || order;

  if (ensured.status !== "paid") {
    return { sent: false, skipped: true, error: "not paid", order: ensured };
  }

  if (ensured.confirmationEmailSent && !meta?.force) {
    return { sent: true, skipped: true, order: ensured };
  }

  if (!isMailConfigured()) {
    return {
      sent: false,
      skipped: true,
      error: "SMTP not configured",
      order: ensured,
    };
  }

  if (!ensured.participantId) {
    securityLog("error", "CONFIRM_MAIL_MISSING_ID", {
      requestId: meta?.requestId,
      orderId: ensured.orderId,
      source: meta?.source,
    });
    return {
      sent: false,
      error: "participantId missing after backfill",
      order: ensured,
    };
  }

  const claimed = await claimConfirmationEmailSend(ensured.orderId);
  if (!claimed) {
    // Another worker is sending or already finished
    const latest = (await ensurePaidParticipantId(ensured.orderId)) || ensured;
    return {
      sent: Boolean(latest.confirmationEmailSent),
      skipped: true,
      order: latest,
    };
  }

  const mail = await sendParticipantConfirmationEmail(claimed);
  await markConfirmationEmailResult(claimed.orderId, {
    sent: mail.sent,
    error: mail.error,
  });

  if (!mail.sent) {
    securityLog("warn", "CONFIRM_MAIL_FAIL", {
      requestId: meta?.requestId,
      orderId: claimed.orderId,
      source: meta?.source,
      err: mail.error,
    });
  } else {
    securityLog("info", "CONFIRM_MAIL_OK", {
      requestId: meta?.requestId,
      orderId: claimed.orderId,
      source: meta?.source,
    });
  }

  const refreshed =
    (await ensurePaidParticipantId(claimed.orderId)) || claimed;
  return {
    sent: mail.sent,
    error: mail.error,
    order: refreshed,
  };
}
