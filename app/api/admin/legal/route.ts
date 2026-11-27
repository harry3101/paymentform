import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import {
  getLegalDocs,
  updateLegalDoc,
  type LegalDocKey,
} from "@/lib/legal-store";

export async function GET(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const docs = await getLegalDocs();
  return NextResponse.json({ ok: true, docs });
}

export async function PUT(request: Request) {
  if (!isAuthorizedAdmin(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      key?: string;
      title?: string;
      body?: string;
    };
    const key = body.key as LegalDocKey;
    if (key !== "privacy" && key !== "cookies") {
      return NextResponse.json(
        { ok: false, error: "key must be privacy or cookies" },
        { status: 400 }
      );
    }
    if (body.body !== undefined && String(body.body).trim().length < 20) {
      return NextResponse.json(
        { ok: false, error: "Body is too short" },
        { status: 400 }
      );
    }

    const doc = await updateLegalDoc(key, {
      title: body.title,
      body: body.body,
    });
    return NextResponse.json({ ok: true, key, doc });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
  }
}
