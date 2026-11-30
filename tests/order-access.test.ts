import { describe, expect, it, vi } from "vitest";

vi.stubEnv("ORDER_ACCESS_SECRET", "test-order-access-secret-value");

import {
  assertOrderAccess,
  assertPaidAccess,
  assertPendingAccess,
  createOrderAccessToken,
} from "@/lib/order-access";

describe("order access tokens", () => {
  const orderId = "ord_abc12345";
  const token = createOrderAccessToken(orderId);

  it("accepts pending token for pending registration", () => {
    const order = {
      orderId,
      accessToken: token,
      status: "pending_payment" as const,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    expect(assertPendingAccess(order as never, token)).toBe(true);
    expect(assertPaidAccess(order as never, token)).toBe(false);
  });

  it("rejects expired pending", () => {
    const order = {
      orderId,
      accessToken: token,
      status: "pending_payment" as const,
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    };
    expect(assertOrderAccess(order, token)).toBe(false);
    expect(assertPendingAccess(order as never, token)).toBe(false);
  });

  it("allows paid token only when status is paid", () => {
    const paid = {
      orderId,
      accessToken: token,
      status: "paid" as const,
      expiresAt: null,
    };
    expect(assertPaidAccess(paid as never, token)).toBe(true);
    expect(assertPaidAccess(paid as never, "wrong")).toBe(false);
  });
});
