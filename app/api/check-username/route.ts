import { isUsernameTaken } from "@/lib/payment-store";
import { apiError, apiOk, newRequestId } from "@/lib/security/errors";
import { z } from "zod";

export const runtime = "nodejs";

const schema = z
  .object({
    username: z
      .string()
      .trim()
      .transform((v) => v.replace(/^@/, "").toLowerCase())
      .pipe(z.string().regex(/^[a-z0-9_]{3,24}$/)),
  })
  .strict();

/**
 * POST /api/check-username — body: { username }
 * Username is not email/phone PII, but keep it out of query strings anyway.
 */
export async function POST(request: Request) {
  const requestId = newRequestId();
  if (request.headers.get("content-type")?.includes("application/json") !== true) {
    return apiError(415, "INVALID_REQUEST", "Unsupported content type", {
      requestId,
    });
  }

  try {
    const raw = await request.json().catch(() => null);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      return apiOk(
        {
          available: false,
          error: "Use 3–24 characters: letters, numbers, or underscore only.",
        },
        200,
        requestId
      );
    }

    const username = parsed.data.username;
    const taken = await isUsernameTaken(username);
    return apiOk(
      {
        username,
        available: !taken,
        error: taken ? "Username already taken" : null,
      },
      200,
      requestId
    );
  } catch {
    return apiError(500, "SERVER_ERROR", "Something went wrong", { requestId });
  }
}

export async function GET() {
  return apiError(405, "INVALID_REQUEST", "Use POST with a JSON body", {
    requestId: newRequestId(),
  });
}
