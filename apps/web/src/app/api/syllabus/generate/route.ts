import { NextRequest, NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import { workerPost } from "@/lib/worker";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();
    const result = await workerPost("/worker/generate-syllabus", {
      user_id: user.id,
      material_ids: Array.isArray(body.materialIds) ? body.materialIds : [],
      domain: body.domain ?? "SOFTWARE_AI",
      target_level: body.targetLevel ?? "INTERMEDIATE",
      focus_topic: body.focusTopic || null,
      task_count: Number(body.taskCount ?? 3),
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Syllabus generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
