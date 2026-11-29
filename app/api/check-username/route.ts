import { NextResponse } from "next/server";
import { isUsernameTaken } from "@/lib/payment-store";

/**
 * GET /api/check-username?username=foo
 * Live username availability for the registration form.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const username = String(searchParams.get("username") || "")
      .trim()
      .replace(/^@/, "")
      .toLowerCase();

    if (!username) {
      return NextResponse.json({
        ok: true,
        available: false,
        error: "Username is required",
      });
    }

    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      return NextResponse.json({
        ok: true,
        available: false,
        error: "Use 3–24 characters: letters, numbers, or underscore only.",
      });
    }

    const taken = await isUsernameTaken(username);
    return NextResponse.json({
      ok: true,
      username,
      available: !taken,
      error: taken ? "Username already taken" : null,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not check username";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
