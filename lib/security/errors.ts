import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { securityLog } from "./redact";

export type ApiErrorCode =
  | "INVALID_REQUEST"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "CONFLICT"
  | "PAYMENT_REQUIRED"
  | "RATE_LIMITED"
  | "SERVER_ERROR";

export function newRequestId(): string {
  return randomBytes(8).toString("hex");
}

export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  options?: {
    requestId?: string;
    field?: string;
    fields?: string[];
    extra?: Record<string, unknown>;
    log?: Record<string, unknown>;
  }
): NextResponse {
  const requestId = options?.requestId || newRequestId();
  if (options?.log) {
    securityLog(status >= 500 ? "error" : "warn", code, {
      requestId,
      status,
      ...options.log,
    });
  }
  return NextResponse.json(
    {
      ok: false,
      error: code,
      message,
      requestId,
      ...(options?.field ? { field: options.field } : {}),
      ...(options?.fields ? { fields: options.fields } : {}),
      ...(options?.extra || {}),
    },
    { status, headers: { "x-request-id": requestId } }
  );
}

export function apiOk(
  data: Record<string, unknown>,
  status = 200,
  requestId?: string
): NextResponse {
  const id = requestId || newRequestId();
  return NextResponse.json(
    { ok: true, requestId: id, ...data },
    { status, headers: { "x-request-id": id } }
  );
}
