import { NextRequest, NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import { workerPost } from "@/lib/worker";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();
    const query = String(body.query ?? "").trim();
    if (!query) {
      return NextResponse.json({ error: "query is required" }, { status: 400 });
    }

    const result = await workerPost<{ results: unknown[] }>("/worker/search-knowledge", {
      user_id: user.id,
      query,
      top_k: Number(body.topK ?? 6),
      domain: body.domain || null,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Semantic search failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
