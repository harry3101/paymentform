import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Optional CORS for same-site tooling. Admin UI is same-origin (/12-30teext).
 */
export function middleware(request: NextRequest) {
  const origin = request.headers.get("origin") || "";
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");
  const allowed = new Set(
    [appUrl, "http://localhost:3000", "http://127.0.0.1:3000"].filter(Boolean)
  );

  const isAllowed = !origin || allowed.has(origin);

  if (request.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    if (isAllowed && origin) {
      preflight.headers.set("Access-Control-Allow-Origin", origin);
      preflight.headers.set(
        "Access-Control-Allow-Methods",
        "GET,POST,PATCH,PUT,DELETE,OPTIONS"
      );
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
    response.headers.set(
      "Access-Control-Allow-Methods",
      "GET,POST,PATCH,PUT,DELETE,OPTIONS"
    );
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
