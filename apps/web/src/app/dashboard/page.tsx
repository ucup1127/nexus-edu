import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen, FolderGit2, Radar, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DashboardActions, ScheduleSessionRow } from "@/components/DashboardClient";
import { getOwnerUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DOMAIN_META } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getOwnerUser();
  if (!user) redirect("/login");

  const [
    todaySessions,
    missedCount,
    activeTasks,
    materialsCount,
    portfolioCount,
    latestForecasts,
  ] = await Promise.all([
    prisma.studySchedule.findMany({
      where: {
        userId: user.id,
        status: { in: ["PLANNED", "COMPLETED"] },
      },
      orderBy: [{ scheduledDate: "asc" }, { startTimeLabel: "asc" }],
      take: 8,
    }),
    prisma.studySchedule.count({
      where: { userId: user.id, status: "MISSED" },
    }),
    prisma.task.findMany({
      where: {
        userId: user.id,
        status: { in: ["REMEDIAL", "IN_PROGRESS", "SCHEDULED", "BACKLOG"] },
      },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      take: 6,
    }),
    prisma.material.count({ where: { userId: user.id, status: "READY" } }),
    prisma.portfolioProject.count({ where: { userId: user.id, isPublished: true } }),
    prisma.skillForecast.findMany({
      where: { userId: user.id, quadrant: "HIGH_LEVERAGE" },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
  ]);

  return (
    <AppShell ownerEmail={user.email}>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-brass">
            NEXUS-EDU / Command Desk
          </p>
          <h1 className="mt-1 font-serif text-4xl text-parchment">
            Today&apos;s Focus &amp; Adaptive Trajectory
          </h1>
        </div>
        <DashboardActions initialMissedCount={missedCount} />
      </div>

      {/* Metrics Strip */}
      <section className="mt-6 grid gap-px border border-rule bg-rule sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-charcoal p-5">
          <p className="font-mono text-[11px] uppercase tracking-widest text-vellum">
            Knowledge Artifacts
          </p>
          <p className="mt-2 font-mono text-3xl text-parchment">{materialsCount}</p>
          <Link
            href="/learn"
            className="mt-3 inline-flex items-center gap-1 font-mono text-[11px] text-brass hover:underline"
          >
            <span>Open Indonesian Library</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="bg-charcoal p-5">
          <p className="font-mono text-[11px] uppercase tracking-widest text-vellum">
            Active Project Briefs
          </p>
          <p className="mt-2 font-mono text-3xl text-parchment">{activeTasks.length}</p>
          <Link
            href="/tasks"
            className="mt-3 inline-flex items-center gap-1 font-mono text-[11px] text-brass hover:underline"
          >
            <span>Submission Console</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="bg-charcoal p-5">
          <p className="font-mono text-[11px] uppercase tracking-widest text-vellum">
            Verified Folio Pieces
          </p>
          <p className="mt-2 font-mono text-3xl text-verdigris">{portfolioCount}</p>
          <Link
            href="/portfolio"
            className="mt-3 inline-flex items-center gap-1 font-mono text-[11px] text-verdigris hover:underline"
          >
            <span>View Public Showcase</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="bg-charcoal p-5">
          <p className="font-mono text-[11px] uppercase tracking-widest text-vellum">
            Weekly Capacity
          </p>
          <p className="mt-2 font-mono text-2xl text-parchment">
            {user.weeklyWeekdayHours}h/wd · {user.weeklyWeekendHours}h/we
          </p>
          <p className="mt-3 font-mono text-[11px] text-vellum">
            Timezone: {user.timezone}
          </p>
        </div>
      </section>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        {/* Left: Today's Adaptive Schedule */}
        <section className="editorial-card p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-rule pb-4">
            <h2 className="font-serif text-2xl">Scheduled Study Queue (SM-2)</h2>
            <Link
              href="/tasks#scheduler"
              className="font-mono text-xs uppercase tracking-wider text-brass hover:underline"
            >
              Configure Weights →
            </Link>
          </div>

          {todaySessions.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-vellum">
                No study sessions planned yet. Generate tasks via Library &amp; Mentor, then click &ldquo;Rebuild 7-Day Plan&rdquo;.
              </p>
            </div>
          ) : (
            <div className="mt-2">
              {todaySessions.map((session) => (
                <ScheduleSessionRow
                  key={session.id}
                  session={{
                    id: session.id,
                    title: session.title,
                    domain: session.domain,
                    scheduledDate: session.scheduledDate.toISOString(),
                    startTimeLabel: session.startTimeLabel,
                    durationMinutes: session.durationMinutes,
                    isReviewSession: session.isReviewSession,
                    status: session.status,
                    syncedToN8n: session.syncedToN8n,
                    taskId: session.taskId,
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* Right: Active Tasks & High-Leverage Radar */}
        <div className="space-y-6 lg:col-span-5">
          <section className="editorial-card p-6">
            <div className="flex items-center justify-between border-b border-rule pb-4">
              <div className="flex items-center gap-2">
                <FolderGit2 className="h-4 w-4 text-brass" />
                <h2 className="font-serif text-xl">Active Project Tasks</h2>
              </div>
              <Link href="/tasks" className="font-mono text-xs text-brass hover:underline">
                All Tasks →
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {activeTasks.length === 0 ? (
                <p className="text-sm text-vellum">
                  No active project briefs. Ingest a source in{" "}
                  <Link href="/ingest" className="text-brass underline">
                    Ingest
                  </Link>{" "}
                  and generate a syllabus.
                </p>
              ) : (
                activeTasks.map((task) => {
                  const dom = DOMAIN_META[task.domain];
                  return (
                    <Link
                      key={task.id}
                      href={`/tasks?taskId=${task.id}`}
                      className="block border border-rule bg-obsidian p-3.5 transition-colors hover:border-brass"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`border px-1.5 py-0.5 font-mono text-[10px] ${dom.accent}`}>
                          {dom.short}
                        </span>
                        <span
                          className={`font-mono text-[10px] uppercase ${
                            task.status === "REMEDIAL" ? "text-crimson" : "text-vellum"
                          }`}
                        >
                          {task.status}
                        </span>
                      </div>
                      <p className="mt-2 font-serif text-base text-parchment">{task.title}</p>
                    </Link>
                  );
                })
              )}
            </div>
          </section>

          <section className="editorial-card p-6">
            <div className="flex items-center justify-between border-b border-rule pb-4">
              <div className="flex items-center gap-2">
                <Radar className="h-4 w-4 text-verdigris" />
                <h2 className="font-serif text-xl">High-Leverage Radar</h2>
              </div>
              <Link href="/radar" className="font-mono text-xs text-brass hover:underline">
                Full Matrix →
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {latestForecasts.length === 0 ? (
                <p className="text-sm text-vellum">
                  Run the arXiv + GitHub trend scraper in Skill Radar to populate 1–5 year predictions.
                </p>
              ) : (
                latestForecasts.map((f) => (
                  <div key={f.id} className="border-b border-rule pb-3 last:border-b-0 last:pb-0">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase text-verdigris">
                      <span>{f.horizon.replace("_", " ")}</span>
                      <span>CONF {(f.confidenceScore * 100).toFixed(0)}%</span>
                    </div>
                    <p className="mt-1 font-medium text-parchment">{f.skillName}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-vellum">{f.rationale}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="editorial-panel flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-brass" />
              <div>
                <p className="font-mono text-xs uppercase text-parchment">Quick Ingest</p>
                <p className="text-xs text-vellum">Upload PDF to MinIO or scrape URL</p>
              </div>
            </div>
            <Link href="/ingest" className="btn-brass px-3 py-1.5 font-mono text-xs uppercase">
              <BookOpen className="inline h-3.5 w-3.5 mr-1" />
              Ingest
            </Link>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
