import { describe, expect, it } from "vitest";
import {
  createPaymentSchema,
  normalizeEmail,
  normalizePhoneE164,
  phoneLast10,
  submitSchema,
  verifyPaymentSchema,
} from "@/lib/security/validation";
import { escapeHtml } from "@/lib/security/html";
import { csvSafeCell } from "@/lib/security/csv";
import { redact, redactEmail, redactForLog } from "@/lib/security/redact";

describe("createPaymentSchema mass-assignment", () => {
  const valid = {
    fullName: "Medh Kumar",
    username: "medh_k",
    email: "Medh@Example.COM",
    phone: "9876543210",
    college: "Test College",
    courseYear: "B.Tech 3",
    notes: "",
  };

  it("accepts allow-listed fields and normalizes email", () => {
    const r = createPaymentSchema.safeParse(valid);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.email).toBe("medh@example.com");
  });

  it("rejects unknown fields (role, status, amount)", () => {
    for (const extra of [
      { role: "admin" },
      { status: "paid" },
      { amount: 1 },
      { price: 99 },
    ]) {
      const r = createPaymentSchema.safeParse({ ...valid, ...extra });
      expect(r.success).toBe(false);
    }
  });

  it("rejects HTML / XSS in fullName", () => {
    const r = createPaymentSchema.safeParse({
      ...valid,
      fullName: '<img src=x onerror="alert(1)">',
    });
    expect(r.success).toBe(false);
  });

  it("rejects control characters in notes", () => {
    const r = createPaymentSchema.safeParse({
      ...valid,
      notes: "hello\u0000world",
    });
    expect(r.success).toBe(false);
  });
});

describe("verifyPaymentSchema", () => {
  it("requires pendingRef or orderId", () => {
    const r = verifyPaymentSchema.safeParse({
      razorpay_order_id: "order_abc12345",
      razorpay_payment_id: "pay_abc12345",
      razorpay_signature: "a".repeat(32),
      accessToken: "b".repeat(32),
    });
    expect(r.success).toBe(false);
  });

  it("rejects unknown fields", () => {
    const r = verifyPaymentSchema.safeParse({
      pendingRef: "ord_12345678",
      pendingToken: "t".repeat(32),
      razorpay_order_id: "order_abc12345",
      razorpay_payment_id: "pay_abc12345",
      razorpay_signature: "a".repeat(32),
      status: "paid",
    });
    expect(r.success).toBe(false);
  });
});

describe("submitSchema", () => {
  it("rejects amount / paymentStatus pollution", () => {
    const r = submitSchema.safeParse({
      fullName: "Medh",
      email: "a@b.co",
      phone: "9876543210",
      orderId: "ord_12345678",
      accessToken: "t".repeat(32),
      amount: 1,
      paymentStatus: "paid",
    });
    expect(r.success).toBe(false);
  });
});

describe("phone / email normalize", () => {
  it("normalizes email case", () => {
    expect(normalizeEmail("  Foo@Bar.COM ")).toBe("foo@bar.com");
  });

  it("normalizes IN phones to E.164", () => {
    expect(normalizePhoneE164("9876543210")).toBe("+919876543210");
    expect(normalizePhoneE164("+91 98765 43210")).toBe("+919876543210");
    expect(normalizePhoneE164("98...")).toBeNull();
  });

  it("matches phones by last 10 digits only", () => {
    expect(phoneLast10("+919876543210")).toBe("9876543210");
    expect(phoneLast10("9876543210")).toBe("9876543210");
    expect(phoneLast10("+91 98765 43210")).toBe("9876543210");
    expect(phoneLast10("09876543210")).toBe("9876543210");
    expect(phoneLast10("12345")).toBeNull();
  });
});

describe("escape / csv / redact", () => {
  it("escapes HTML", () => {
    expect(escapeHtml('<script>alert("x")</script>')).toContain("&lt;script&gt;");
    expect(escapeHtml('<script>alert("x")</script>')).not.toContain("<script>");
  });

  it("prefixes CSV formula cells", () => {
    expect(csvSafeCell("=CMD()")).toMatch(/^"'?=CMD/);
    expect(csvSafeCell("+1-555")).toMatch(/^"/);
    expect(csvSafeCell("normal")).toBe("normal");
  });

  it("redacts PII in logs", () => {
    expect(redactEmail("alice@example.com")).toMatch(/^a\*\*\*@/);
    expect(redact("pay_abcdefghij", 4)).toMatch(/ghij$/);
    const out = redactForLog({
      email: "alice@example.com",
      accessToken: "supersecrettokenvalue",
      ok: true,
    }) as Record<string, unknown>;
    expect(String(out.email)).not.toBe("alice@example.com");
    expect(String(out.accessToken)).not.toBe("supersecrettokenvalue");
    expect(out.ok).toBe(true);
  });
});
