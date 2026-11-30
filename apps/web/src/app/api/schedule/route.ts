import { ScheduleStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  dispatchN8nSync,
  generateAdaptiveWeekSchedule,
  rescheduleMissedSessions,
} from "@/lib/scheduler";

export async function GET() {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  const [prefs, sessions] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: {
        weeklyWeekdayHours: true,
        weeklyWeekendHours: true,
        domainWeights: true,
        timezone: true,
        n8nWebhookUrl: true,
      },
    }),
    prisma.studySchedule.findMany({
      where: { userId: user.id },
      include: {
        task: {
          select: {
            id: true,
            title: true,
            status: true,
            difficulty: true,
            sm2IntervalDays: true,
            sm2EaseFactor: true,
          },
        },
      },
      orderBy: [{ scheduledDate: "asc" }, { startTimeLabel: "asc" }],
      take: 60,
    }),
  ]);

  return NextResponse.json({
    preferences: {
      weeklyWeekdayHours: prefs?.weeklyWeekdayHours ?? 1.5,
      weeklyWeekendHours: prefs?.weeklyWeekendHours ?? 4.0,
      domainWeights: prefs?.domainWeights ?? {
        SOFTWARE_AI: 50,
        FOREIGN_LANG: 30,
        CREATIVE_DIR: 20,
      },
      timezone: prefs?.timezone ?? "Asia/Jakarta",
      n8nWebhookUrl: prefs?.n8nWebhookUrl ?? null,
    },
    sessions,
  });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();
    const action = String(body.action ?? "generate");

    if (action === "generate") {
      const result = await generateAdaptiveWeekSchedule(user.id);
      return NextResponse.json(result);
    }
    if (action === "reschedule_missed") {
      const result = await rescheduleMissedSessions(user.id);
      return NextResponse.json(result);
    }
    if (action === "sync_n8n") {
      const result = await dispatchN8nSync(user.id);
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Scheduler action failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const body = await req.json();

    if (body.sessionId && body.status) {
      const updated = await prisma.studySchedule.updateMany({
        where: { id: String(body.sessionId), userId: user.id },
        data: { status: body.status as ScheduleStatus },
      });
      return NextResponse.json({ updated });
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        weeklyWeekdayHours:
          body.weeklyWeekdayHours !== undefined ? Number(body.weeklyWeekdayHours) : undefined,
        weeklyWeekendHours:
          body.weeklyWeekendHours !== undefined ? Number(body.weeklyWeekendHours) : undefined,
        domainWeights: body.domainWeights ?? undefined,
        n8nWebhookUrl: body.n8nWebhookUrl !== undefined ? body.n8nWebhookUrl : undefined,
      },
      select: {
        weeklyWeekdayHours: true,
        weeklyWeekendHours: true,
        domainWeights: true,
        n8nWebhookUrl: true,
      },
    });

    return NextResponse.json({ preferences: updatedUser });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update schedule";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
