import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_CERTIFICATION_SETTINGS,
  generateCertificateId,
} from "@/lib/certification-store";
import {
  decryptCredential,
  encryptCredential,
  generateStrongPassword,
} from "@/lib/credential-crypto";
import {
  buildCertificateEmailContent,
  buildPasswordLaunchEmailContent,
  sendCertificateEmail,
  sendPasswordLaunchEmail,
} from "@/lib/launch-mail";
import { DEFAULT_PASSWORD_LAUNCH_SETTINGS } from "@/lib/password-launch-store";
import type { PaymentOrder } from "@/lib/payment-store";
import { renderCertificateHtml } from "@/lib/certificate-template.mjs";

const sampleOrder: PaymentOrder = {
  participantId: "SECRET-PID-99",
  orderId: "ord_test_launch",
  accessToken: "tok",
  razorpayOrderId: "order_rzp_1",
  amount: 99,
  currency: "INR",
  status: "paid",
  paymentId: "pay_1",
  signature: null,
  student: {
    fullName: "Ada <Lovelace>",
    username: "ada_sec",
    email: "ada@example.com",
    phone: "+919876543210",
    college: "Test College",
    courseYear: "3rd Year",
    notes: "",
  },
  submitted: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  paidAt: new Date().toISOString(),
};

describe("certification and password launch safety defaults", () => {
  it("keeps certification paused by default and password launch unlocked with hackathon login URL", () => {
    expect(DEFAULT_CERTIFICATION_SETTINGS.sendingEnabled).toBe(false);
    expect(DEFAULT_PASSWORD_LAUNCH_SETTINGS.sendingEnabled).toBe(true);
    expect(DEFAULT_PASSWORD_LAUNCH_SETTINGS.loginUrl).toBe(
      "https://soc-arena-web.onrender.com"
    );
  });

  it("refuses to send certification email while paused", async () => {
    const res = await sendCertificateEmail(sampleOrder, {
      ...DEFAULT_CERTIFICATION_SETTINGS,
      sendingEnabled: false,
    });
    expect(res.sent).toBe(false);
    expect(res.error).toMatch(/paused/i);
  });

  it("refuses to send password launch email while paused", async () => {
    const res = await sendPasswordLaunchEmail(
      sampleOrder,
      { ...DEFAULT_PASSWORD_LAUNCH_SETTINGS, sendingEnabled: false },
      "TempPass#123"
    );
    expect(res.sent).toBe(false);
    expect(res.error).toMatch(/paused/i);
  });
});

describe("certification and password launch email builders", () => {
  it("builds certificate email without exposing participantId and escapes HTML", () => {
    const certId = generateCertificateId();
    expect(certId).toMatch(/^CERT-[0-9A-F]{8}$/);

    const { subject, text, html } = buildCertificateEmailContent(
      sampleOrder,
      {
        ...DEFAULT_CERTIFICATION_SETTINGS,
        subject: "Cert for {{name}}",
        bodyMessage: "Hi {{name}} {{username}} id={{participantId}} cert={{certificateId}}",
      },
      {
        orderId: sampleOrder.orderId,
        certificateId: certId,
        fileUrl: "",
        fileName: "",
        sent: false,
        sentAt: null,
        lastError: null,
        updatedAt: new Date().toISOString(),
      }
    );

    expect(subject).toContain("Ada <Lovelace>");
    expect(text).toContain("@ada_sec");
    expect(text).toContain(certId);
    expect(text).not.toContain("SECRET-PID-99");
    expect(html).not.toContain("SECRET-PID-99");
    expect(html).toContain("Ada &lt;Lovelace&gt;");
    expect(html).toContain(certId);
    expect(text).toContain("Presented to: Ada <Lovelace>");
    expect(html).toContain("Presented to: Ada &lt;Lovelace&gt;");
  });

  it("still injects student full name in email even if {{name}} is omitted from template", () => {
    const { text, html } = buildCertificateEmailContent(
      sampleOrder,
      {
        ...DEFAULT_CERTIFICATION_SETTINGS,
        subject: "Your Certificate",
        bodyMessage: "Congratulations on completing SOC Arena 2026!",
      },
      null
    );
    expect(text).toContain("Hi Ada <Lovelace>");
    expect(text).toContain("Presented to: Ada <Lovelace>");
    expect(html).toContain("Presented to: Ada &lt;Lovelace&gt;");
  });

  it("builds password launch email cleanly without exposing participantId", () => {
    const { text, html } = buildPasswordLaunchEmailContent(
      sampleOrder,
      {
        ...DEFAULT_PASSWORD_LAUNCH_SETTINGS,
        loginUrl: "https://arena.example.com/login",
        bodyMessage:
          "Hi {{name}}, user={{username}}, pwd={{password}}, pid={{participantId}}",
      },
      "Str0ng&Pass!"
    );

    expect(text).toContain("@ada_sec");
    expect(text).toContain("Str0ng&Pass!");
    expect(text).toContain("https://arena.example.com/login");
    expect(text).not.toContain("SECRET-PID-99");
    expect(html).not.toContain("SECRET-PID-99");
    expect(html).toContain("Str0ng&amp;Pass!");
    expect(html).toContain("href=\"https://arena.example.com/login\"");
  });
});

describe("credential crypto", () => {
  const prevSecret = process.env.ADMIN_SECRET;
  const prevCredKey = process.env.CREDENTIAL_ENCRYPTION_KEY;

  beforeEach(() => {
    process.env.ADMIN_SECRET = "unit-test-secret-key-32-chars-minimum";
    delete process.env.CREDENTIAL_ENCRYPTION_KEY;
  });

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = prevSecret;
    if (prevCredKey === undefined) delete process.env.CREDENTIAL_ENCRYPTION_KEY;
    else process.env.CREDENTIAL_ENCRYPTION_KEY = prevCredKey;
  });

  it("encrypts and decrypts credentials and rejects tampering", () => {
    const enc = encryptCredential("MyLaunch#2026");
    expect(enc).not.toContain("MyLaunch#2026");
    expect(decryptCredential(enc)).toBe("MyLaunch#2026");

    const parts = enc.split(":");
    parts[3] = Buffer.from("tampered").toString("base64");
    expect(() => decryptCredential(parts.join(":"))).toThrow();
  });

  it("generates strong passwords of requested length", () => {
    const withSymbols = generateStrongPassword({
      length: 14,
      includeSymbols: true,
    });
    expect(withSymbols).toHaveLength(14);
    expect(withSymbols).toMatch(/[a-z]/);
    expect(withSymbols).toMatch(/[A-Z]/);
    expect(withSymbols).toMatch(/[0-9]/);
    expect(withSymbols).toMatch(/[!@#$%&*\-_]/);

    const noSymbols = generateStrongPassword({
      length: 10,
      includeSymbols: false,
    });
    expect(noSymbols).toHaveLength(10);
    expect(noSymbols).toMatch(/^[a-zA-Z0-9]+$/);
  });
});

describe("certificate HTML template", () => {
  it("renders participant data safely and supports participation and winner modes", () => {
    const dummyAssets = {
      curiousRabit: "data:image/png;base64,AA==",
      techbooz: "data:image/jpeg;base64,AA==",
      beanAndBites: "data:image/jpeg;base64,AA==",
    };

    const participationHtml = renderCertificateHtml({
      fullName: "Harsh <Pathak>",
      certificateId: "SOC26-0025",
      issueDate: "25 Dec 2026",
      assets: dummyAssets,
    });
    expect(participationHtml).toContain("Harsh &lt;Pathak&gt;");
    expect(participationHtml).toContain("SOC26-0025");
    expect(participationHtml).toContain("CERTIFICATE OF PARTICIPATION");
    expect(participationHtml).toContain("SUCCESSFUL PARTICIPATION");

    const winnerHtml = renderCertificateHtml({
      fullName: "A Very Long Participant Name For Auto Resize",
      certificateId: "SOC26-0001",
      issueDate: "25 Dec 2026",
      eyebrow: "CERTIFICATE OF ACHIEVEMENT",
      badgeShort: "1st",
      badgeText: "1ST RANK IN THE HACKATHON",
      assets: dummyAssets,
    });
    expect(winnerHtml).toContain("CERTIFICATE OF ACHIEVEMENT");
    expect(winnerHtml).toContain("1ST RANK IN THE HACKATHON");
    expect(winnerHtml).toContain("font-size:24px");
  });
});
