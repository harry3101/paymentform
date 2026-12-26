import { describe, expect, it } from "vitest";
import type { PaymentOrder } from "@/lib/payment-store";
import { buildWorkshopMeetingEmailContent } from "@/lib/workshop-mail";
import { DEFAULT_WORKSHOP_MEETING_SETTINGS } from "@/lib/workshop-meeting-store";

const sampleOrder: PaymentOrder = {
  participantId: "PART-2026-42",
  orderId: "ord_workshop_test",
  accessToken: "tok",
  razorpayOrderId: "order_rzp",
  amount: 129,
  currency: "INR",
  status: "paid",
  paymentId: "pay_123",
  signature: null,
  student: {
    fullName: "Ada <Lovelace>",
    username: "ada_sec",
    email: "ada@example.com",
    phone: "+919876543210",
    college: "Test College",
    courseYear: "3rd",
    notes: "",
  },
  submitted: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  paidAt: new Date().toISOString(),
};

describe("workshop meeting email builder", () => {
  it("includes participant ID, name, link, password, timings, and platform with HTML escaping", () => {
    const settings = {
      ...DEFAULT_WORKSHOP_MEETING_SETTINGS,
      meetingLink: "https://meethour.io/ROOM123?pcode=abc",
      meetingPassword: "Pass<word>123",
      timings: "1:30 - 3:30 PM",
      platform: "Meet Hour",
    };

    const { text, html } = buildWorkshopMeetingEmailContent(
      sampleOrder,
      settings
    );

    expect(text).toContain("Ada <Lovelace>");
    expect(text).toContain("PART-2026-42");
    expect(text).toContain("https://meethour.io/ROOM123?pcode=abc");
    expect(text).toContain("Pass<word>123");
    expect(text).toContain("1:30 - 3:30 PM");
    expect(text).toContain("Meet Hour");

    expect(html).toContain("Ada &lt;Lovelace&gt;");
    expect(html).toContain("PART-2026-42");
    expect(html).toContain("Pass&lt;word&gt;123");
    expect(html).toContain('href="https://meethour.io/ROOM123?pcode=abc"');
    expect(html).toContain("1:30 - 3:30 PM");
    expect(html).toContain("Meet Hour");
  });

  it("blocks non-http meeting links from rendering as href", () => {
    const { html } = buildWorkshopMeetingEmailContent(sampleOrder, {
      ...DEFAULT_WORKSHOP_MEETING_SETTINGS,
      meetingLink: "javascript:alert(1)",
      meetingPassword: "secret",
    });
    expect(html).not.toContain("javascript:alert(1)");
  });

  it("still includes participant name even if {{name}} is omitted from template body", () => {
    const { text, html } = buildWorkshopMeetingEmailContent(sampleOrder, {
      ...DEFAULT_WORKSHOP_MEETING_SETTINGS,
      bodyMessage: "Join our workshop session!",
      meetingLink: "https://meethour.io/ROOM123",
      meetingPassword: "pw1",
    });
    expect(text).toContain("Hi Ada <Lovelace>");
    expect(text).toContain("Participant ID: PART-2026-42");
    expect(html).toContain("Ada &lt;Lovelace&gt;");
  });
});
