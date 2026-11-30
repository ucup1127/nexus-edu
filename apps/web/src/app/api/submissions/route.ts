import { SubmissionType, TaskStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { gradeSubmissionDirect } from "@/lib/ai-services";
import { requireOwnerApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();
    const taskId = String(body.taskId ?? "").trim();
    const submissionType =
      (body.submissionType as SubmissionType) ?? SubmissionType.GITHUB_REPO;
    const githubRepoUrl = body.githubRepoUrl
      ? String(body.githubRepoUrl).trim()
      : null;
    const liveDemoUrl = body.liveDemoUrl ? String(body.liveDemoUrl).trim() : null;
    const contentMarkdown = body.contentMarkdown
      ? String(body.contentMarkdown)
      : null;

    if (!taskId) {
      return NextResponse.json({ error: "taskId is required" }, { status: 400 });
    }
    if (submissionType === SubmissionType.GITHUB_REPO && !githubRepoUrl) {
      return NextResponse.json(
        { error: "Masukkan URL repositori GitHub publik terlebih dahulu." },
        { status: 400 }
      );
    }
    if (submissionType === SubmissionType.RICH_TEXT && !contentMarkdown?.trim()) {
      return NextResponse.json(
        { error: "Isi ringkasan atau dokumentasi karya terlebih dahulu." },
        { status: 400 }
      );
    }

    const task = await prisma.task.findFirst({
      where: { id: taskId, userId: user.id },
    });
    if (!task) {
      return NextResponse.json({ error: "Proyek tidak ditemukan" }, { status: 404 });
    }

    const submission = await prisma.submission.create({
      data: {
        taskId: task.id,
        userId: user.id,
        submissionType,
        githubRepoUrl,
        liveDemoUrl,
        contentMarkdown,
        status: "PENDING",
      },
    });

    await prisma.task.update({
      where: { id: task.id },
      data: { status: TaskStatus.SUBMITTED },
    });

    const gradingResult = await gradeSubmissionDirect({
      submissionId: submission.id,
    });

    const updatedSubmission = await prisma.submission.findUnique({
      where: { id: submission.id },
    });

    return NextResponse.json(
      { submission: updatedSubmission, gradingResult },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Auto-grading failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
