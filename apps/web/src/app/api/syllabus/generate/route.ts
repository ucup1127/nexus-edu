import { LearningDomain } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { generateCourseSyllabusDirect } from "@/lib/ai-services";
import { requireOwnerApi } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();
    const result = await generateCourseSyllabusDirect({
      userId: user.id,
      materialIds: Array.isArray(body.materialIds) ? body.materialIds : [],
      domain: (body.domain as LearningDomain) ?? LearningDomain.SOFTWARE_AI,
      targetLevel: body.targetLevel ?? "INTERMEDIATE",
      focusTopic: body.focusTopic ? String(body.focusTopic) : null,
      sessionCount: Number(body.sessionCount ?? body.taskCount ?? 4),
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Syllabus generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
