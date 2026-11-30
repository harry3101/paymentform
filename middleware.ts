import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

function securityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  res.headers.set(
    "Strict-Transport-Security",
    "max-age=63072000; includeSubDomains; preload"
  );
  // Allow Razorpay Checkout frames + scripts
  res.headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://checkout.razorpay.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com",
      "frame-src https://api.razorpay.com https://checkout.razorpay.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ")
  );
  return res;
}

/**
 * Own origin + configured allow-list.
 * Always include the host serving this request so Vercel/custom domains
 * work even when NEXT_PUBLIC_APP_URL is missing or still localhost.
 */
function allowedOrigins(request: NextRequest): Set<string> {
  const allowed = new Set<string>();

  // Same deployment the browser is talking to
  allowed.add(request.nextUrl.origin);

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
  if (appUrl) allowed.add(appUrl);

  const vercelUrl = (process.env.VERCEL_URL || "").trim().replace(/^https?:\/\//, "");
  if (vercelUrl) allowed.add(`https://${vercelUrl}`);

  for (const part of (process.env.ALLOWED_ORIGINS || "").split(",")) {
    const o = part.trim().replace(/\/$/, "");
    if (o) allowed.add(o);
  }

  allowed.add("http://localhost:3000");
  allowed.add("http://127.0.0.1:3000");

  return allowed;
}

/**
 * CORS (own origin only) + security headers for API routes.
 */
export function middleware(request: NextRequest) {
  const origin = request.headers.get("origin") || "";
  const allowed = allowedOrigins(request);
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
    return securityHeaders(preflight);
  }

  if (origin && !isAllowed) {
    return securityHeaders(
      NextResponse.json(
        { ok: false, error: "UNAUTHORIZED", message: "Origin not allowed" },
        { status: 403 }
      )
    );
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
  return securityHeaders(response);
}

export const config = {
  matcher: [
    "/api/:path*",
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
