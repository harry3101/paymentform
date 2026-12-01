import { describe, expect, it } from "vitest";
import { applyVars, buildParticipantContent } from "@/lib/mail";
import type { PaymentOrder } from "@/lib/payment-store";
import { DEFAULT_PARTICIPANT_EMAIL_TEMPLATE } from "@/lib/email-template-store";

const order: PaymentOrder = {
  participantId: "ABC123XY",
  orderId: "ord_test_1",
  accessToken: "tok",
  razorpayOrderId: "order_x",
  amount: 1,
  currency: "INR",
  status: "paid",
  paymentId: "pay_x",
  signature: null,
  student: {
    fullName: "Test User",
    username: "test_user",
    email: "t@example.com",
    phone: "+919876543210",
    college: "C",
    courseYear: "Y",
    notes: "",
  },
  submitted: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  paidAt: new Date().toISOString(),
};

describe("participant confirmation mail content", () => {
  it("shows username and strips participantId placeholders", () => {
    const out = applyVars(
      "USER={{username}} ID={{participantId}}",
      order
    );
    expect(out).toContain("@test_user");
    expect(out).not.toContain("ABC123XY");
  });

  it("never includes participant ID in participant mail", () => {
    const tpl = {
      ...DEFAULT_PARTICIPANT_EMAIL_TEMPLATE,
      thankYouMessage:
        "Hi {{name}}, username {{username}}, id {{participantId}}",
      subject: "Thanks",
    };
    const { text, html, subject } = buildParticipantContent(order, tpl);
    expect(text).toContain("@test_user");
    expect(html).toContain("@test_user");
    expect(text).not.toContain("ABC123XY");
    expect(html).not.toContain("ABC123XY");
    expect(subject).not.toContain("ABC123XY");
    expect(html).not.toMatch(/Participant ID/i);
  });
});
