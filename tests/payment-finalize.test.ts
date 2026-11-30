import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPaymentByPaymentId: vi.fn(),
  getPaymentByRazorpayOrderId: vi.fn(),
  updateRegistrationPaid: vi.fn(),
  ensureUniqueParticipantId: vi.fn(),
  fetchRazorpayPayment: vi.fn(),
  verifyCheckoutSignature: vi.fn(),
  getRazorpayConfig: vi.fn(),
  amountToPaise: vi.fn((n: number) => Math.round(n * 100)),
}));

vi.mock("@/lib/payment-store", () => ({
  getPaymentByPaymentId: mocks.getPaymentByPaymentId,
  getPaymentByRazorpayOrderId: mocks.getPaymentByRazorpayOrderId,
  updateRegistrationPaid: mocks.updateRegistrationPaid,
  ensureUniqueParticipantId: mocks.ensureUniqueParticipantId,
}));

vi.mock("@/lib/razorpay", () => ({
  fetchRazorpayPayment: mocks.fetchRazorpayPayment,
  verifyCheckoutSignature: mocks.verifyCheckoutSignature,
  getRazorpayConfig: mocks.getRazorpayConfig,
  amountToPaise: mocks.amountToPaise,
}));

vi.mock("@/lib/security/redact", () => ({
  securityLog: vi.fn(),
}));

import { finalizePaidRegistration } from "@/lib/payment-finalize";

const baseOrder = {
  orderId: "ord_local_1",
  accessToken: "tok",
  razorpayOrderId: "order_rzp_1",
  amount: 499,
  currency: "INR",
  status: "pending_payment" as const,
  paymentId: null,
  signature: null,
  participantId: null,
  student: {
    fullName: "Test",
    email: "t@example.com",
    phone: "+919876543210",
    college: "C",
    courseYear: "Y",
    notes: "",
  },
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  paidAt: null,
  expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
};

describe("finalizePaidRegistration idempotency", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getRazorpayConfig.mockReturnValue({ isConfigured: true });
    mocks.ensureUniqueParticipantId.mockResolvedValue("PARTID01");
    mocks.verifyCheckoutSignature.mockReturnValue(true);
    mocks.fetchRazorpayPayment.mockResolvedValue({
      id: "pay_1",
      order_id: "order_rzp_1",
      status: "captured",
      amount: 49900,
      currency: "INR",
    });
  });

  it("replays return the same participant without re-updating", async () => {
    const paid = {
      ...baseOrder,
      status: "paid" as const,
      paymentId: "pay_1",
      participantId: "PARTID01",
    };
    mocks.getPaymentByPaymentId.mockResolvedValue(paid);

    const results = [];
    for (let i = 0; i < 5; i++) {
      results.push(
        await finalizePaidRegistration({
          orderId: "ord_local_1",
          razorpayOrderId: "order_rzp_1",
          razorpayPaymentId: "pay_1",
          razorpaySignature: "sig",
          source: "checkout",
          expectedAmountInr: 499,
          expectedCurrency: "INR",
        })
      );
    }

    expect(results.every((r) => r.ok && r.replay)).toBe(true);
    expect(
      results.every(
        (r) => r.ok && r.order.participantId === "PARTID01"
      )
    ).toBe(true);
    expect(mocks.updateRegistrationPaid).not.toHaveBeenCalled();
    expect(mocks.fetchRazorpayPayment).not.toHaveBeenCalled();
  });

  it("handles 20 parallel identical verifies with unique constraint race", async () => {
    const paid = {
      ...baseOrder,
      status: "paid" as const,
      paymentId: "pay_1",
      participantId: "PARTID01",
    };
    let updates = 0;
    mocks.getPaymentByPaymentId.mockImplementation(async () =>
      updates > 0 ? paid : null
    );
    mocks.getPaymentByRazorpayOrderId.mockResolvedValue(baseOrder);
    mocks.updateRegistrationPaid.mockImplementation(async () => {
      updates += 1;
      if (updates === 1) return paid;
      throw Object.assign(new Error("dup"), { code: 11000 });
    });

    const settled = await Promise.all(
      Array.from({ length: 20 }, () =>
        finalizePaidRegistration({
          orderId: "ord_local_1",
          razorpayOrderId: "order_rzp_1",
          razorpayPaymentId: "pay_1",
          razorpaySignature: "sig",
          source: "checkout",
          expectedAmountInr: 499,
          expectedCurrency: "INR",
        })
      )
    );

    const ok = settled.filter((r) => r.ok);
    expect(ok.length).toBe(20);
    expect(ok.every((r) => r.ok && r.order.participantId === "PARTID01")).toBe(
      true
    );
    expect(updates).toBeGreaterThanOrEqual(1);
  });

  it("rejects tampered signature", async () => {
    mocks.getPaymentByPaymentId.mockResolvedValue(null);
    mocks.getPaymentByRazorpayOrderId.mockResolvedValue(baseOrder);
    mocks.verifyCheckoutSignature.mockReturnValue(false);

    const r = await finalizePaidRegistration({
      orderId: "ord_local_1",
      razorpayOrderId: "order_rzp_1",
      razorpayPaymentId: "pay_1",
      razorpaySignature: "bad",
      source: "checkout",
      expectedAmountInr: 499,
      expectedCurrency: "INR",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("BAD_SIGNATURE");
  });

  it("rejects wrong order_id", async () => {
    mocks.getPaymentByPaymentId.mockResolvedValue(null);
    mocks.getPaymentByRazorpayOrderId.mockResolvedValue({
      ...baseOrder,
      orderId: "ord_other",
    });

    const r = await finalizePaidRegistration({
      orderId: "ord_local_1",
      razorpayOrderId: "order_rzp_1",
      razorpayPaymentId: "pay_1",
      razorpaySignature: "sig",
      source: "checkout",
      expectedAmountInr: 499,
      expectedCurrency: "INR",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("ORDER_MISMATCH");
  });

  it("rejects wrong amount from Razorpay API", async () => {
    mocks.getPaymentByPaymentId.mockResolvedValue(null);
    mocks.getPaymentByRazorpayOrderId.mockResolvedValue(baseOrder);
    mocks.fetchRazorpayPayment.mockResolvedValue({
      id: "pay_1",
      order_id: "order_rzp_1",
      status: "captured",
      amount: 100,
      currency: "INR",
    });

    const r = await finalizePaidRegistration({
      orderId: "ord_local_1",
      razorpayOrderId: "order_rzp_1",
      razorpayPaymentId: "pay_1",
      razorpaySignature: "sig",
      source: "checkout",
      expectedAmountInr: 499,
      expectedCurrency: "INR",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("AMOUNT_MISMATCH");
  });

  it("conflicts when payment_id already tied to another registration", async () => {
    mocks.getPaymentByPaymentId.mockResolvedValue({
      ...baseOrder,
      orderId: "ord_other",
      status: "paid",
      paymentId: "pay_1",
      participantId: "OTHER01",
    });

    const r = await finalizePaidRegistration({
      orderId: "ord_local_1",
      razorpayOrderId: "order_rzp_1",
      razorpayPaymentId: "pay_1",
      razorpaySignature: "sig",
      source: "checkout",
      expectedAmountInr: 499,
      expectedCurrency: "INR",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("CONFLICT");
  });
});
