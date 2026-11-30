import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  Code2,
  Compass,
  Cpu,
  Database,
  Flame,
  Gift,
  Play,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DashboardActions, ScheduleSessionRow } from "@/components/DashboardClient";
import { getOwnerIdentityFast } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DOMAIN_META, formatMinutes, TASK_STATUS_ID } from "@/lib/utils";

export const dynamic = "force-dynamic";

const DAY_LABELS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export default async function DashboardPage() {
  const user = await getOwnerIdentityFast();
  if (!user) redirect("/login");

  const [
    userPrefs,
    todaySessions,
    missedCount,
    completedCount,
    activeTasks,
    materialsCount,
    portfolioCount,
    skillNodes,
    latestForecasts,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { weeklyWeekdayHours: true },
    }),
    prisma.studySchedule.findMany({
      where: {
        userId: user.id,
        status: { in: ["PLANNED", "COMPLETED"] },
      },
      orderBy: [{ scheduledDate: "asc" }, { startTimeLabel: "asc" }],
      take: 6,
    }),
    prisma.studySchedule.count({
      where: { userId: user.id, status: "MISSED" },
    }),
    prisma.studySchedule.count({
      where: { userId: user.id, status: "COMPLETED" },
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
    prisma.skillNode.findMany({
      where: { userId: user.id },
      orderBy: { proficiency: "desc" },
      take: 5,
    }),
    prisma.skillForecast.findMany({
      where: {
        userId: user.id,
        quadrant: "HIGH_LEVERAGE",
        skillName: { not: "__MACRO_WORLD_REPORT__" },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    }),
  ]);

  const ownerName = user.name || user.email.split("@")[0] || "Pembelajar";
  const featuredTask = activeTasks[0] ?? null;

  // Daily goal progress calculation
  const targetMinutes = Math.max(
    30,
    Math.round((userPrefs?.weeklyWeekdayHours ?? 1.5) * 60)
  );
  const completedMinutesToday = todaySessions
    .filter((s) => s.status === "COMPLETED")
    .reduce((acc, s) => acc + s.durationMinutes, 0);
  const goalPct = Math.min(100, Math.round((completedMinutesToday / targetMinutes) * 100));
  const ringRadius = 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (goalPct / 100) * ringCircumference;

  // Determine which weekdays have completed sessions
  const activeWeekdays = new Set(
    todaySessions
      .filter((s) => s.status === "COMPLETED")
      .map((s) => {
        const day = s.scheduledDate.getDay(); // 0=Sun..6=Sat
        return day === 0 ? 6 : day - 1; // 0=Sen..6=Min
      })
  );

  const skillCards = [
    {
      title: "AI & Sistem",
      subtitle: `${materialsCount} materi siap`,
      href: "/learn",
      icon: Cpu,
      bg: "bg-pastel-purpleBg",
      color: "text-pastel-purpleText",
    },
    {
      title: "Bahasa Pemrograman",
      subtitle: "TS, Python, Go, SQL",
      href: "/learn",
      icon: Code2,
      bg: "bg-pastel-coralBg",
      color: "text-pastel-coralText",
    },
    {
      title: "Framework & DB",
      subtitle: "Adonis, Mongo, Next.js",
      href: "/learn",
      icon: Database,
      bg: "bg-pastel-mintBg",
      color: "text-pastel-mintText",
    },
    {
      title: "Cari Materi AI",
      subtitle: "Saran & alur proyek",
      href: "/learn#cari-materi",
      icon: Compass,
      bg: "bg-pastel-amberBg",
      color: "text-pastel-amberText",
    },
  ];

  return (
    <AppShell
      ownerEmail={user.email}
      ownerName={user.name}
      streakDays={Math.max(1, completedCount)}
      verifiedCount={portfolioCount}
    >
      <div className="grid gap-6 xl:grid-cols-12">
        {/* MAIN CENTER COLUMN */}
        <div className="space-y-6 xl:col-span-8">
          {/* Hero Welcome Banner (Lingora-inspired) */}
          <section className="relative overflow-hidden rounded-3xl border border-brand-tint bg-gradient-to-br from-[#D7ECFF] via-[#EAF4FF] to-[#CBE5FF] p-6 shadow-card sm:p-8">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-ink shadow-sm">
                <Sparkles className="h-3.5 w-3.5 text-brand" />
                <span>Mentor AI Aktif</span>
              </span>
              <Link
                href="/tasks#scheduler"
                className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3.5 py-1 text-xs font-semibold text-ink shadow-sm transition hover:bg-white"
              >
                <span>Kapasitas: {userPrefs?.weeklyWeekdayHours ?? 1.5}j/hari</span>
                <ChevronRight className="h-3.5 w-3.5 text-muted" />
              </Link>
            </div>

            <div className="grid items-center gap-6 md:grid-cols-12">
              <div className="md:col-span-7">
                <h1 className="font-display text-3xl font-extrabold leading-tight text-ink sm:text-4xl">
                  Selamat belajar,{" "}
                  <span className="text-brand">{ownerName}!</span> 👋
                </h1>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Satu langkah lebih dekat menuju penguasaan keahlian dan portofolio terverifikasi berikutnya.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href={featuredTask ? `/tasks?taskId=${featuredTask.id}` : "/learn#cari-materi"}
                    className="btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm"
                  >
                    <span>
                      {featuredTask ? "Lanjutkan Belajar" : "Cari Materi Pertama"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/learn#cari-materi"
                    className="btn-secondary inline-flex items-center gap-2 px-5 py-3 text-sm"
                  >
                    <Compass className="h-4 w-4 text-brand" />
                    <span>Saran Materi AI</span>
                  </Link>
                </div>
              </div>

              <div className="md:col-span-5">
                <div className="overflow-hidden rounded-2xl border border-white/80 bg-white/50 p-1.5 shadow-sm backdrop-blur-sm">
                  <img
                    src="/images/mascot-hero.jpg"
                    alt="Maskot Belajar NEXUS-EDU"
                    className="h-44 w-full rounded-xl object-cover sm:h-48"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Lanjutkan Belajar Card */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink">
                Lanjutkan Belajar
              </h2>
              <Link
                href="/tasks"
                className="text-xs font-semibold text-brand hover:underline"
              >
                Lihat Semua
              </Link>
            </div>

            {featuredTask ? (
              <div className="flex flex-col justify-between gap-4 rounded-3xl border border-brand-tint bg-gradient-to-r from-[#EEF5FF] to-[#F7FAFF] p-5 shadow-card sm:flex-row sm:items-center">
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-brand shadow-sm">
                    <BookOpen className="h-7 w-7" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          DOMAIN_META[featuredTask.domain].badge
                        }`}
                      >
                        {DOMAIN_META[featuredTask.domain].short}
                      </span>
                      <span className="text-xs font-medium text-muted">
                        {TASK_STATUS_ID[featuredTask.status] ?? featuredTask.status} •{" "}
                        {formatMinutes(featuredTask.estimatedMinutes)}
                      </span>
                    </div>
                    <h3 className="mt-1.5 truncate font-display text-lg font-bold text-ink">
                      {featuredTask.title}
                    </h3>
                    <div className="mt-2.5 flex items-center gap-3">
                      <div className="h-2 w-40 overflow-hidden rounded-full bg-white sm:w-56">
                        <div
                          className="h-full rounded-full bg-brand"
                          style={{
                            width:
                              featuredTask.status === "IN_PROGRESS"
                                ? "60%"
                                : featuredTask.status === "REMEDIAL"
                                ? "45%"
                                : "20%",
                          }}
                        />
                      </div>
                      <span className="font-mono text-xs font-semibold text-muted">
                        {featuredTask.status === "IN_PROGRESS"
                          ? "60%"
                          : featuredTask.status === "REMEDIAL"
                          ? "Revisi"
                          : "Siap"}
                      </span>
                    </div>
                  </div>
                </div>

                <Link
                  href={`/tasks?taskId=${featuredTask.id}`}
                  className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-6 py-3 text-sm"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Mulai</span>
                </Link>
              </div>
            ) : (
              <div className="clean-card flex flex-wrap items-center justify-between gap-4 p-6">
                <div>
                  <h3 className="font-display text-base font-bold text-ink">
                    Belum Ada Proyek Aktif
                  </h3>
                  <p className="mt-1 text-sm text-muted">
                    Unggah PDF/artikel di menu Unggah Materi lalu buat silabus proyek pertamamu.
                  </p>
                </div>
                <Link href="/ingest" className="btn-primary px-5 py-2.5 text-xs">
                  Unggah Materi
                </Link>
              </div>
            )}
          </section>

          {/* Asah Kemampuan (Build Your Skills - 4 Pastel Cards) */}
          <section>
            <h2 className="mb-3 font-display text-lg font-bold text-ink">
              Asah Kemampuan
            </h2>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              {skillCards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.title}
                    href={card.href}
                    className="clean-card group flex items-center justify-between gap-3 p-4 transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-float"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${card.bg} ${card.color}`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-ink">{card.title}</p>
                        <p className="text-xs text-muted">{card.subtitle}</p>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Jadwal Belajar Adaptif SM-2 */}
          <section className="clean-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-4">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  Jadwal Belajar Adaptif (SM-2)
                </h2>
                <p className="text-xs text-muted">
                  Prioritas otomatis untuk revisi proyek &amp; pembagian bobot domain belajar.
                </p>
              </div>
              <DashboardActions initialMissedCount={missedCount} />
            </div>

            {todaySessions.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted">
                Belum ada jadwal sesi. Klik <strong>Susun Rencana 7 Hari</strong> setelah memiliki tugas proyek.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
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
        </div>

        {/* RIGHT SIDEBAR RAIL */}
        <aside className="space-y-6 xl:col-span-4">
          {/* Target Harian (Circular Progress Ring) */}
          <section className="clean-card p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-ink">
                Target Harianmu
              </h2>
              <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                Hari Ini
              </span>
            </div>

            <div className="mt-5 flex items-center gap-5">
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96">
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke="#E8EEF7"
                    strokeWidth="8"
                  />
                  <circle
                    cx="48"
                    cy="48"
                    r={ringRadius}
                    fill="none"
                    stroke="#1D6BFF"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <Flame className="h-4 w-4 text-amber-500" />
                  <span className="mt-0.5 font-display text-xs font-extrabold text-ink">
                    {completedMinutesToday}/{targetMinutes}m
                  </span>
                </div>
              </div>

              <div>
                <p className="font-display text-base font-bold text-ink">
                  {goalPct >= 100 ? "Target Tercapai!" : "Tetap Konsisten!"}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Kamu sudah menyelesaikan {completedCount} sesi belajar dan memiliki{" "}
                  {portfolioCount} karya terverifikasi.
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-7 gap-1.5 text-center">
              {DAY_LABELS.map((day, idx) => {
                const done = activeWeekdays.has(idx);
                return (
                  <div key={day} className="flex flex-col items-center gap-1.5">
                    <div
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                        done
                          ? "bg-brand text-white"
                          : "border border-subtle bg-canvas text-muted"
                      }`}
                    >
                      {done && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <span className="text-[11px] font-medium text-muted">{day}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Peta Penguasaan Skill Pribadi */}
          <section className="clean-card p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-ink">
                Peta Keahlianmu
              </h2>
              <Link
                href="/radar"
                className="text-xs font-semibold text-brand hover:underline"
              >
                Kelola
              </Link>
            </div>

            <div className="mt-4 space-y-2.5">
              {skillNodes.length === 0 ? (
                <p className="rounded-2xl bg-surfaceSoft p-4 text-xs text-muted">
                  Belum ada data keahlian. Tambahkan keahlianmu di menu Radar Karir.
                </p>
              ) : (
                skillNodes.map((node, index) => (
                  <div
                    key={node.id}
                    className="flex items-center justify-between rounded-2xl bg-surfaceSoft px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          index === 0
                            ? "bg-amber-100 text-amber-600"
                            : index === 1
                            ? "bg-brand-soft text-brand"
                            : "bg-white text-muted"
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span className="text-sm font-semibold text-ink">
                        {node.name}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-brand">
                      {node.proficiency}%
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Reward / Milestone Card */}
          <section className="rounded-3xl border border-brand-tint bg-gradient-to-br from-[#E2F0FF] to-[#EEF6FF] p-5 shadow-card">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-brand shadow-sm">
                <Gift className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <p className="font-display text-sm font-bold text-ink">
                  Target Portofolio Publik
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Selesaikan tugas dengan skor audit ≥ 80 untuk membuka publikasi otomatis ke Portofolio!
                </p>
                <div className="mt-3 flex items-center gap-2.5">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-white">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{
                        width: `${Math.min(100, Math.max(15, portfolioCount * 20))}%`,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[11px] font-bold text-brand">
                    {portfolioCount} / 5
                  </span>
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
