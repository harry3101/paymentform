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
  it("replaces participantId and username placeholders", () => {
    const out = applyVars(
      "ID={{participantId}} USER={{username}}",
      order
    );
    expect(out).toContain("ABC123XY");
    expect(out).toContain("@test_user");
  });

  it("always includes participant ID even if template omits it", () => {
    const tpl = {
      ...DEFAULT_PARTICIPANT_EMAIL_TEMPLATE,
      thankYouMessage: "Hi {{name}}, only username {{username}}",
      subject: "Thanks",
    };
    const { text, html, subject } = buildParticipantContent(order, tpl);
    expect(text).toContain("Participant ID: ABC123XY");
    expect(text).toContain("@test_user");
    expect(html).toContain("ABC123XY");
    expect(html).toContain("Your Participant ID");
    expect(subject).toContain("ABC123XY");
  });
});
