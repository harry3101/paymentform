import { NextResponse } from "next/server";
import { getLegalDoc, getLegalDocs, type LegalDocKey } from "@/lib/legal-store";

/** Public legal docs for privacy / cookies pages */
export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key") as LegalDocKey | null;
  if (key === "privacy" || key === "cookies") {
    const doc = await getLegalDoc(key);
    return NextResponse.json({ ok: true, key, doc });
  }
  const docs = await getLegalDocs();
  return NextResponse.json({ ok: true, docs });
}
