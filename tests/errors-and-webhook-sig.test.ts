import { describe, expect, it, vi } from "vitest";
import crypto from "crypto";
import { apiError } from "@/lib/security/errors";

describe("apiError disclosure", () => {
  it("returns generic payload without stack", async () => {
    const res = apiError(500, "SERVER_ERROR", "Something went wrong", {
      requestId: "abc123",
      log: { stack: "Error: secret\n at foo" },
    });
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.requestId).toBe("abc123");
    expect(JSON.stringify(body)).not.toMatch(/stack|Razorpay|at foo/i);
  });
});

describe("webhook signature helper", () => {
  it("rejects bad signatures via timingSafeEqual path", async () => {
    vi.resetModules();
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", "whsec_test_secret");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "key_secret");
    const { verifyWebhookSignature } = await import("@/lib/razorpay");
    const raw = JSON.stringify({ id: "evt_1", event: "payment.captured" });
    const good = crypto
      .createHmac("sha256", "whsec_test_secret")
      .update(raw)
      .digest("hex");
    expect(verifyWebhookSignature(raw, good)).toBe(true);
    expect(verifyWebhookSignature(raw, "0".repeat(good.length))).toBe(false);
    expect(verifyWebhookSignature(raw, "short")).toBe(false);
  });
});
