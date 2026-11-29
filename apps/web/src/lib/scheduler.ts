import { LearningDomain, ScheduleStatus, TaskStatus } from "@prisma/client";
import { prisma } from "./prisma";

export type DomainWeights = {
  SOFTWARE_AI: number;
  FOREIGN_LANG: number;
  CREATIVE_DIR: number;
};

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

/**
 * Generates an adaptive 7-day study schedule respecting:
 * - User's weekday/weekend capacity
 * - Domain weightings (e.g., 50% Tech, 30% Language, 20% Creative)
 * - Priority 1: SM-2 due reviews & REMEDIAL tasks
 * - Priority 2: Active/Backlog project tasks balanced by domain weights
 */
export async function generateAdaptiveWeekSchedule(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const weights = (user.domainWeights as DomainWeights | null) ?? {
    SOFTWARE_AI: 50,
    FOREIGN_LANG: 30,
    CREATIVE_DIR: 20,
  };

  const today = startOfDay(new Date());
  const horizonEnd = addDays(today, 7);

  // Mark past uncompleted sessions as MISSED automatically
  await prisma.studySchedule.updateMany({
    where: {
      userId,
      status: ScheduleStatus.PLANNED,
      scheduledDate: { lt: today },
    },
    data: { status: ScheduleStatus.MISSED },
  });

  // Clear future PLANNED auto-generated sessions to rebuild cleanly
  await prisma.studySchedule.deleteMany({
    where: {
      userId,
      status: ScheduleStatus.PLANNED,
      scheduledDate: { gte: today, lt: horizonEnd },
    },
  });

  const candidateTasks = await prisma.task.findMany({
    where: {
      userId,
      status: {
        in: [
          TaskStatus.REMEDIAL,
          TaskStatus.IN_PROGRESS,
          TaskStatus.SCHEDULED,
          TaskStatus.BACKLOG,
        ],
      },
    },
    orderBy: [
      { status: "asc" },
      { nextReviewAt: "asc" },
      { createdAt: "asc" },
    ],
  });

  if (candidateTasks.length === 0) {
    return { createdCount: 0, sessions: [] };
  }

  // Prioritize REMEDIAL & SM-2 due items first, then balance by domain weight
  const remedialAndDue = candidateTasks.filter(
    (t) =>
      t.status === TaskStatus.REMEDIAL ||
      (t.nextReviewAt !== null && t.nextReviewAt <= horizonEnd)
  );
  const regularTasks = candidateTasks.filter(
    (t) => !remedialAndDue.some((r) => r.id === t.id)
  );

  const byDomain: Record<LearningDomain, typeof regularTasks> = {
    SOFTWARE_AI: regularTasks.filter((t) => t.domain === LearningDomain.SOFTWARE_AI),
    FOREIGN_LANG: regularTasks.filter((t) => t.domain === LearningDomain.FOREIGN_LANG),
    CREATIVE_DIR: regularTasks.filter((t) => t.domain === LearningDomain.CREATIVE_DIR),
  };

  // Build weighted round-robin queue
  const totalWeight = Math.max(
    1,
    (weights.SOFTWARE_AI || 50) + (weights.FOREIGN_LANG || 30) + (weights.CREATIVE_DIR || 20)
  );
  const domainSlots: LearningDomain[] = [
    ...Array(Math.max(1, Math.round(((weights.SOFTWARE_AI || 50) / totalWeight) * 10))).fill(
      LearningDomain.SOFTWARE_AI
    ),
    ...Array(Math.max(1, Math.round(((weights.FOREIGN_LANG || 30) / totalWeight) * 10))).fill(
      LearningDomain.FOREIGN_LANG
    ),
    ...Array(Math.max(1, Math.round(((weights.CREATIVE_DIR || 20) / totalWeight) * 10))).fill(
      LearningDomain.CREATIVE_DIR
    ),
  ];

  const orderedQueue: Array<{ task: (typeof candidateTasks)[number]; isReview: boolean }> =
    remedialAndDue.map((task) => ({ task, isReview: true }));

  let safety = 0;
  while (
    (byDomain.SOFTWARE_AI.length > 0 ||
      byDomain.FOREIGN_LANG.length > 0 ||
      byDomain.CREATIVE_DIR.length > 0) &&
    safety < 60
  ) {
    const dom = domainSlots[safety % domainSlots.length];
    const nextTask = byDomain[dom].shift();
    if (nextTask) {
      orderedQueue.push({ task: nextTask, isReview: false });
    }
    safety++;
  }

  const createdSessions = [];
  let queueIdx = 0;

  for (let offset = 0; offset < 7 && queueIdx < orderedQueue.length; offset++) {
    const date = addDays(today, offset);
    const dailyMinutesBudget = Math.round(
      (isWeekend(date) ? user.weeklyWeekendHours : user.weeklyWeekdayHours) * 60
    );

    let usedMinutes = 0;
    let slotIndex = 0;

    while (usedMinutes < dailyMinutesBudget && queueIdx < orderedQueue.length) {
      const item = orderedQueue[queueIdx];
      const remaining = dailyMinutesBudget - usedMinutes;
      const chunkMinutes = Math.min(remaining, Math.max(45, Math.min(90, item.task.estimatedMinutes)));
      if (chunkMinutes < 30) break;

      const startHour = isWeekend(date) ? 9 + slotIndex * 2 : 19 + slotIndex;
      const startTimeLabel = `${String(Math.min(22, startHour)).padStart(2, "0")}:00`;

      const session = await prisma.studySchedule.create({
        data: {
          userId,
          taskId: item.task.id,
          title: item.isReview
            ? `[SM-2 REVIEW] ${item.task.title}`
            : item.task.title,
          domain: item.task.domain,
          scheduledDate: date,
          startTimeLabel,
          durationMinutes: chunkMinutes,
          isReviewSession: item.isReview,
          status: ScheduleStatus.PLANNED,
          notes: item.isReview
            ? `Spaced repetition interval: ${item.task.sm2IntervalDays}d (EF ${item.task.sm2EaseFactor})`
            : `Allocated from ${item.task.domain} domain weighting`,
        },
      });

      if (item.task.status === TaskStatus.BACKLOG) {
        await prisma.task.update({
          where: { id: item.task.id },
          data: { status: TaskStatus.SCHEDULED },
        });
      }

      createdSessions.push(session);
      usedMinutes += chunkMinutes;
      slotIndex += 1;
      queueIdx += 1;
    }
  }

  return { createdCount: createdSessions.length, sessions: createdSessions };
}

/**
 * 1-Click Dynamic Reschedule: takes all MISSED sessions and shifts them starting today/tomorrow.
 */
export async function rescheduleMissedSessions(userId: string) {
  const missed = await prisma.studySchedule.findMany({
    where: { userId, status: ScheduleStatus.MISSED },
    orderBy: { scheduledDate: "asc" },
  });

  if (missed.length === 0) {
    return { rescheduledCount: 0, sessions: [] };
  }

  const today = startOfDay(new Date());
  const updated = [];

  for (let i = 0; i < missed.length; i++) {
    const targetDate = addDays(today, i);
    const old = missed[i];

    await prisma.studySchedule.update({
      where: { id: old.id },
      data: { status: ScheduleStatus.RESCHEDULED },
    });

    const newSession = await prisma.studySchedule.create({
      data: {
        userId,
        taskId: old.taskId,
        title: old.title.startsWith("[RESCHEDULED]")
          ? old.title
          : `[RESCHEDULED] ${old.title}`,
        domain: old.domain,
        scheduledDate: targetDate,
        startTimeLabel: old.startTimeLabel,
        durationMinutes: old.durationMinutes,
        isReviewSession: old.isReviewSession,
        status: ScheduleStatus.PLANNED,
        notes: `Dynamically shifted from ${old.scheduledDate.toISOString().slice(0, 10)}`,
      },
    });
    updated.push(newSession);
  }

  return { rescheduledCount: updated.length, sessions: updated };
}

/**
 * Dispatch today's planned sessions to external n8n webhook (Google Tasks/Calendar + WhatsApp/Telegram).
 */
export async function dispatchN8nSync(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const webhookUrl = user.n8nWebhookUrl || process.env.N8N_WEBHOOK_URL;
  if (!webhookUrl) {
    return { dispatched: false, reason: "N8N_WEBHOOK_URL not configured" };
  }

  const today = startOfDay(new Date());
  const tomorrow = addDays(today, 2);

  const sessions = await prisma.studySchedule.findMany({
    where: {
      userId,
      status: ScheduleStatus.PLANNED,
      scheduledDate: { gte: today, lt: tomorrow },
    },
    include: {
      task: {
        select: { id: true, title: true, difficulty: true, taskType: true, estimatedMinutes: true },
      },
    },
    orderBy: { scheduledDate: "asc" },
  });

  const payload = {
    source: "NEXUS-EDU",
    ownerEmail: user.email,
    timezone: user.timezone,
    generatedAt: new Date().toISOString(),
    sessions: sessions.map((s) => ({
      scheduleId: s.id,
      title: s.title,
      domain: s.domain,
      date: s.scheduledDate.toISOString().slice(0, 10),
      startTime: s.startTimeLabel,
      durationMinutes: s.durationMinutes,
      isReviewSession: s.isReviewSession,
      task: s.task,
    })),
  };

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.N8N_WEBHOOK_SECRET) {
    headers["Authorization"] = `Bearer ${process.env.N8N_WEBHOOK_SECRET}`;
  }

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    throw new Error(`n8n webhook returned ${res.status}`);
  }

  await prisma.studySchedule.updateMany({
    where: { id: { in: sessions.map((s) => s.id) } },
    data: { syncedToN8n: true },
  });

  return { dispatched: true, count: sessions.length };
}
