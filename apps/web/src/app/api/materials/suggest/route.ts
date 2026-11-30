import { NextRequest, NextResponse } from "next/server";
import { suggestMaterialsDirect } from "@/lib/ai-services";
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

    const targetLevel = body.targetLevel || "INTERMEDIATE";

    try {
      const workerBase = (process.env.WORKER_BASE_URL ?? "").trim();
      if (workerBase && !(process.env.VERCEL && /localhost|127\.0\.0\.1/i.test(workerBase))) {
        const result = await workerPost("/worker/suggest-materials", {
          user_id: user.id,
          topic,
          domain: body.domain || null,
          target_level: targetLevel,
        });
        return NextResponse.json(result);
      }
    } catch {
      // Fallback to serverless web-grounded Gemini search
    }

    const result = await suggestMaterialsDirect({ topic, targetLevel });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mencarikan saran materi";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
