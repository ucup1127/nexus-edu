import { NextRequest, NextResponse } from "next/server";
import type { CourseSessionModule } from "@/lib/ai-services";
import { requireOwnerApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  const syllabi = await prisma.syllabus.findMany({
    where: { userId: user.id },
    include: {
      tasks: {
        select: {
          id: true,
          title: true,
          taskType: true,
          difficulty: true,
          status: true,
          estimatedMinutes: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ syllabi });
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();
    const syllabusId = String(body.syllabusId ?? "").trim();
    const sessionNumber = Number(body.sessionNumber ?? 0);
    const answers = Array.isArray(body.answers) ? body.answers.map(Number) : [];

    if (!syllabusId || !sessionNumber) {
      return NextResponse.json(
        { error: "syllabusId dan sessionNumber wajib diisi" },
        { status: 400 }
      );
    }

    const existing = await prisma.syllabus.findFirst({
      where: { id: syllabusId, userId: user.id },
    });

    if (!existing) {
      return NextResponse.json({ error: "Kursus tidak ditemukan" }, { status: 404 });
    }

    const modules = Array.isArray(existing.modules)
      ? (existing.modules as unknown as CourseSessionModule[])
      : [];

    let computedScore = 0;
    const updatedModules = modules.map((mod) => {
      if (mod.sessionNumber !== sessionNumber) return mod;
      const quiz = Array.isArray(mod.quiz) ? mod.quiz : [];
      const correctCount = quiz.reduce((acc, q, idx) => {
        return acc + (answers[idx] === q.correctIndex ? 1 : 0);
      }, 0);
      computedScore =
        quiz.length > 0 ? Math.round((correctCount / quiz.length) * 100) : 100;

      return {
        ...mod,
        userAnswers: answers,
        quizScore: computedScore,
        completed: true,
      };
    });

    const updated = await prisma.syllabus.update({
      where: { id: existing.id },
      data: { modules: updatedModules as unknown as never },
      include: {
        tasks: {
          select: {
            id: true,
            title: true,
            taskType: true,
            difficulty: true,
            status: true,
            estimatedMinutes: true,
          },
        },
      },
    });

    return NextResponse.json({
      syllabus: updated,
      sessionNumber,
      quizScore: computedScore,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menyimpan progres kuis";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
