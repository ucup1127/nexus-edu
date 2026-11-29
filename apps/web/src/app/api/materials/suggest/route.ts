import { NextRequest, NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import { workerPost } from "@/lib/worker";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();
    const topic = String(body.topic ?? "").trim();
    if (topic.length < 2) {
      return NextResponse.json(
        { error: "Masukkan topik teknologi minimal 2 karakter (misal: AdonisJS, MongoDB, RAG)." },
        { status: 400 }
      );
    }

    const result = await workerPost("/worker/suggest-materials", {
      user_id: user.id,
      topic,
      domain: body.domain || null,
      target_level: body.targetLevel || "INTERMEDIATE",
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mencarikan saran materi";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
