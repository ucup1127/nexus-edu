import { ScheduleStatus } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

function verifyN8nAuth(req: NextRequest): boolean {
  const expected = process.env.N8N_WEBHOOK_SECRET || process.env.WORKER_API_SECRET || "";
  if (!expected) return false;
  const authHeader = req.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const altHeader = req.headers.get("x-worker-secret") ?? "";
  return token === expected || altHeader === expected;
}

/**
 * External n8n Pull Hook: returns today's & tomorrow's planned study sessions
 * so n8n on the home server can push to Google Tasks / Google Calendar / WhatsApp / Telegram.
 */
export async function GET(req: NextRequest) {
  if (!verifyN8nAuth(req)) {
    return NextResponse.json({ error: "Unauthorized n8n hook" }, { status: 401 });
  }

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 2);

  const sessions = await prisma.studySchedule.findMany({
    where: {
      status: ScheduleStatus.PLANNED,
      scheduledDate: { gte: start, lt: end },
    },
    include: {
      task: {
        select: { id: true, title: true, difficulty: true, estimatedMinutes: true, taskType: true },
      },
    },
    orderBy: [{ scheduledDate: "asc" }, { startTimeLabel: "asc" }],
  });

  return NextResponse.json({
    dateWindowStart: start.toISOString(),
    count: sessions.length,
    sessions,
  });
}

/**
 * Callback from n8n after syncing a session to Google Calendar / Tasks.
 */
export async function POST(req: NextRequest) {
  if (!verifyN8nAuth(req)) {
    return NextResponse.json({ error: "Unauthorized n8n hook" }, { status: 401 });
  }

  const body = await req.json();
  const scheduleId = String(body.scheduleId ?? "");
  if (!scheduleId) {
    return NextResponse.json({ error: "scheduleId is required" }, { status: 400 });
  }

  const updated = await prisma.studySchedule.update({
    where: { id: scheduleId },
    data: {
      syncedToN8n: true,
      externalCalendarId: body.externalCalendarId ? String(body.externalCalendarId) : undefined,
    },
  });

  return NextResponse.json({ updated });
}
