import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isMailConfigured: vi.fn(),
  sendParticipantConfirmationEmail: vi.fn(),
  ensurePaidParticipantId: vi.fn(),
  claimConfirmationEmailSend: vi.fn(),
  markConfirmationEmailResult: vi.fn(),
  clearConfirmationEmailFlags: vi.fn(),
  securityLog: vi.fn(),
}));

vi.mock("@/lib/mail", () => ({
  isMailConfigured: mocks.isMailConfigured,
  sendParticipantConfirmationEmail: mocks.sendParticipantConfirmationEmail,
}));

vi.mock("@/lib/payment-store", () => ({
  ensurePaidParticipantId: mocks.ensurePaidParticipantId,
  claimConfirmationEmailSend: mocks.claimConfirmationEmailSend,
  markConfirmationEmailResult: mocks.markConfirmationEmailResult,
  clearConfirmationEmailFlags: mocks.clearConfirmationEmailFlags,
}));

vi.mock("@/lib/security/redact", () => ({
  securityLog: mocks.securityLog,
}));

import { sendConfirmationForPaidOrder } from "@/lib/send-confirmation";

const paidOrder = {
  orderId: "ord_1",
  accessToken: "tok",
  razorpayOrderId: "order_rzp",
  amount: 99,
  currency: "INR",
  status: "paid" as const,
  paymentId: "pay_1",
  signature: "sig",
  participantId: "ABC12345",
  student: {
    fullName: "A",
    email: "a@example.com",
    phone: "+919999999999",
    college: "C",
    courseYear: "1",
    notes: "",
  },
  confirmationEmailSent: false,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  paidAt: new Date().toISOString(),
};

describe("sendConfirmationForPaidOrder", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isMailConfigured.mockReturnValue(true);
    mocks.ensurePaidParticipantId.mockResolvedValue(paidOrder);
    mocks.claimConfirmationEmailSend.mockResolvedValue(paidOrder);
    mocks.markConfirmationEmailResult.mockResolvedValue(undefined);
    mocks.sendParticipantConfirmationEmail.mockResolvedValue({
      sent: true,
      provider: "smtp",
    });
  });

  it("backfills via ensurePaidParticipantId then sends once", async () => {
    const r = await sendConfirmationForPaidOrder(paidOrder, {
      source: "test",
    });
    expect(r.sent).toBe(true);
    expect(mocks.ensurePaidParticipantId).toHaveBeenCalledWith("ord_1");
    expect(mocks.claimConfirmationEmailSend).toHaveBeenCalledWith("ord_1");
    expect(mocks.sendParticipantConfirmationEmail).toHaveBeenCalledTimes(1);
    expect(mocks.markConfirmationEmailResult).toHaveBeenCalledWith("ord_1", {
      sent: true,
      error: undefined,
    });
  });

  it("skips when already sent", async () => {
    mocks.ensurePaidParticipantId.mockResolvedValue({
      ...paidOrder,
      confirmationEmailSent: true,
    });
    const r = await sendConfirmationForPaidOrder(paidOrder);
    expect(r.sent).toBe(true);
    expect(r.skipped).toBe(true);
    expect(mocks.sendParticipantConfirmationEmail).not.toHaveBeenCalled();
  });

  it("does not send when claim loses the race", async () => {
    mocks.claimConfirmationEmailSend.mockResolvedValue(null);
    const r = await sendConfirmationForPaidOrder(paidOrder);
    expect(r.skipped).toBe(true);
    expect(mocks.sendParticipantConfirmationEmail).not.toHaveBeenCalled();
  });

  it("marks failure so a later submit can retry", async () => {
    mocks.sendParticipantConfirmationEmail.mockResolvedValue({
      sent: false,
      error: "SMTP send timed out after 40000ms",
    });
    const r = await sendConfirmationForPaidOrder(paidOrder);
    expect(r.sent).toBe(false);
    expect(mocks.markConfirmationEmailResult).toHaveBeenCalledWith("ord_1", {
      sent: false,
      error: "SMTP send timed out after 40000ms",
    });
  });

  it("force clears flags and resends for admin", async () => {
    mocks.ensurePaidParticipantId.mockResolvedValue({
      ...paidOrder,
      confirmationEmailSent: true,
    });
    const r = await sendConfirmationForPaidOrder(paidOrder, {
      force: true,
      source: "admin",
    });
    expect(mocks.clearConfirmationEmailFlags).toHaveBeenCalledWith("ord_1");
    expect(r.sent).toBe(true);
    expect(mocks.sendParticipantConfirmationEmail).toHaveBeenCalledTimes(1);
  });
});
