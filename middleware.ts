import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Allow admin app (port 3001) to call main APIs (port 3000).
 */
export function middleware(request: NextRequest) {
  const origin = request.headers.get("origin") || "";
  const allowed = new Set([
    "http://localhost:3001",
    "http://127.0.0.1:3001",
    process.env.ADMIN_ORIGIN || "",
    process.env.NEXT_PUBLIC_APP_URL || "",
  ]);

  const isAllowed = !origin || allowed.has(origin);

  if (request.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    if (isAllowed && origin) {
      preflight.headers.set("Access-Control-Allow-Origin", origin);
      preflight.headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
      preflight.headers.set(
        "Access-Control-Allow-Headers",
        "Content-Type, x-admin-secret, x-order-access-token"
      );
    }
    return preflight;
  }

  const response = NextResponse.next();
  if (isAllowed && origin) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
    response.headers.set(
      "Access-Control-Allow-Headers",
      "Content-Type, x-admin-secret, x-order-access-token"
    );
  }
  return response;
}

export const config = {
  matcher: [
    "/api/admin/:path*",
    "/api/banners",
    "/api/legal",
    "/api/payment/:path*",
  ],
};
