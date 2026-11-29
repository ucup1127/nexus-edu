"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileCode2,
  GitBranch,
  RefreshCw,
  Send,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DOMAIN_META, formatMinutes, TASK_STATUS_ID } from "@/lib/utils";

type Submission = {
  id: string;
  submissionType: "GITHUB_REPO" | "RICH_TEXT";
  githubRepoUrl: string | null;
  liveDemoUrl: string | null;
  status: string;
  score: number | null;
  passed: boolean | null;
  submittedAt: string;
  aiCritique: {
    summary?: string;
    strengths?: string[];
    flaws?: string[];
    securityAndOptimizationTips?: string[];
  } | null;
  revisionSteps: Array<{
    priority: string;
    step: string;
    file_or_section: string;
  }> | null;
};

type TaskItem = {
  id: string;
  title: string;
  domain: keyof typeof DOMAIN_META;
  taskType: string;
  difficulty: string;
  estimatedMinutes: number;
  problemStatement: string;
  realWorldContext: string;
  technicalConstraints: string[];
  acceptanceCriteria: Array<{
    id: string;
    criterion: string;
    weight: number;
    verification_method?: string;
    verificationMethod?: string;
  }>;
  gradingRubric: {
    passing_score?: number;
    passingScore?: number;
    dimensions?: Array<{
      name: string;
      max_points?: number;
      maxPoints?: number;
      description: string;
    }>;
  };
  status: string;
  sm2IntervalDays: number;
  sm2EaseFactor: number;
  submissions: Submission[];
  portfolioProject: { id: string; slug: string; score: number } | null;
};

function TasksWorkspace() {
  const searchParams = useSearchParams();
  const initialTaskId = searchParams.get("taskId");

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);

  const [subType, setSubType] = useState<"GITHUB_REPO" | "RICH_TEXT">("GITHUB_REPO");
  const [githubRepoUrl, setGithubRepoUrl] = useState("");
  const [liveDemoUrl, setLiveDemoUrl] = useState("");
  const [contentMarkdown, setContentMarkdown] = useState("");
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);

  const [weekdayHours, setWeekdayHours] = useState(1.5);
  const [weekendHours, setWeekendHours] = useState(4.0);
  const [weightTech, setWeightTech] = useState(50);
  const [weightLang, setWeightLang] = useState(30);
  const [weightCreative, setWeightCreative] = useState(20);
  const [n8nUrl, setN8nUrl] = useState("");
  const [schedStatus, setSchedStatus] = useState<string | null>(null);

  async function loadAll(preserveTaskId?: string | null) {
    const [tasksRes, schedRes] = await Promise.all([
      fetch("/api/tasks").then((r) => r.json()),
      fetch("/api/schedule").then((r) => r.json()),
    ]);

    const taskList: TaskItem[] = tasksRes.tasks ?? [];
    setTasks(taskList);
    const targetId = preserveTaskId ?? initialTaskId;
    const found = taskList.find((t) => t.id === targetId) ?? taskList[0] ?? null;
    setSelectedTask(found);
    if (found) {
      setSubType(
        found.taskType === "CODING_GITHUB" || found.taskType === "CAPSTONE"
          ? "GITHUB_REPO"
          : "RICH_TEXT"
      );
    }

    if (schedRes.preferences) {
      setWeekdayHours(schedRes.preferences.weeklyWeekdayHours ?? 1.5);
      setWeekendHours(schedRes.preferences.weeklyWeekendHours ?? 4.0);
      setWeightTech(schedRes.preferences.domainWeights?.SOFTWARE_AI ?? 50);
      setWeightLang(schedRes.preferences.domainWeights?.FOREIGN_LANG ?? 30);
      setWeightCreative(schedRes.preferences.domainWeights?.CREATIVE_DIR ?? 20);
      setN8nUrl(schedRes.preferences.n8nWebhookUrl ?? "");
    }
  }

  useEffect(() => {
    loadAll(initialTaskId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmitWork(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTask) return;
    setGrading(true);
    setGradeError(null);

    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: selectedTask.id,
          submissionType: subType,
          githubRepoUrl: subType === "GITHUB_REPO" ? githubRepoUrl : null,
          liveDemoUrl: liveDemoUrl || null,
          contentMarkdown: contentMarkdown || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Audit AI gagal dijalankan");
      await loadAll(selectedTask.id);
    } catch (err) {
      setGradeError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengirim karya"
      );
    } finally {
      setGrading(false);
    }
  }

  async function savePreferencesAndPlan(
    action?: "generate" | "reschedule_missed" | "sync_n8n"
  ) {
    setSchedStatus("Menyimpan...");
    try {
      const patchRes = await fetch("/api/schedule", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weeklyWeekdayHours: weekdayHours,
          weeklyWeekendHours: weekendHours,
          domainWeights: {
            SOFTWARE_AI: weightTech,
            FOREIGN_LANG: weightLang,
            CREATIVE_DIR: weightCreative,
          },
          n8nWebhookUrl: n8nUrl || null,
        }),
      });
      if (!patchRes.ok) throw new Error("Gagal menyimpan preferensi");

      if (action) {
        const actRes = await fetch("/api/schedule", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        const actData = await actRes.json();
        if (!actRes.ok) throw new Error(actData.error || "Aksi penjadwalan gagal");
        setSchedStatus(
          action === "generate"
            ? `Preferensi tersimpan & ${actData.createdCount} sesi belajar dibuat.`
            : action === "reschedule_missed"
            ? `Berhasil menjadwalkan ulang ${actData.rescheduledCount} sesi terlewat.`
            : actData.dispatched
            ? `Berhasil mengirim ${actData.count} sesi ke n8n.`
            : actData.reason || "Sinkronisasi n8n dilewati."
        );
      } else {
        setSchedStatus("Preferensi jadwal diperbarui.");
      }
    } catch (err) {
      setSchedStatus(err instanceof Error ? err.message : "Terjadi kesalahan jadwal");
    }
  }

  const latestSubmission = selectedTask?.submissions?.[0] ?? null;

  return (
    <AppShell>
      <div className="rounded-3xl border border-brand-tint bg-gradient-to-r from-[#EAF3FF] to-[#F6FAFF] p-6 sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand shadow-sm">
          Audit GitHub Otomatis &amp; Penjadwal Adaptif SM-2
        </span>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-ink sm:text-3xl">
          Proyek, Evaluasi Mentor AI &amp; Jadwal
        </h1>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Daftar Tugas Kiri */}
        <aside className="clean-card p-4 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-subtle pb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">
              Daftar Proyek ({tasks.length})
            </span>
            <Link href="/learn" className="text-xs font-semibold text-brand hover:underline">
              + Buat Baru
            </Link>
          </div>

          <div className="mt-3 space-y-2.5">
            {tasks.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted">
                Belum ada tugas proyek. Buat silabus di menu{" "}
                <Link href="/learn" className="font-semibold text-brand underline">
                  Perpustakaan
                </Link>
                .
              </p>
            ) : (
              tasks.map((task) => {
                const dom = DOMAIN_META[task.domain];
                const active = selectedTask?.id === task.id;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      setSelectedTask(task);
                      setSubType(
                        task.taskType === "CODING_GITHUB" || task.taskType === "CAPSTONE"
                          ? "GITHUB_REPO"
                          : "RICH_TEXT"
                      );
                    }}
                    className={`block w-full rounded-2xl border p-3.5 text-left transition-all ${
                      active
                        ? "border-brand bg-brand-soft/60"
                        : "border-subtle bg-surfaceSoft hover:border-brand/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${dom.badge}`}
                      >
                        {dom.short}
                      </span>
                      <span
                        className={`text-[11px] font-bold ${
                          task.status === "PASSED"
                            ? "text-pastel-mintText"
                            : task.status === "REMEDIAL"
                            ? "text-rose-600"
                            : "text-muted"
                        }`}
                      >
                        {TASK_STATUS_ID[task.status] ?? task.status}
                      </span>
                    </div>
                    <p className="mt-2 font-display text-sm font-bold text-ink">
                      {task.title}
                    </p>
                    <p className="mt-1 text-[11px] text-muted">
                      {formatMinutes(task.estimatedMinutes)} • Interval SM-2: {task.sm2IntervalDays} hari
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Detail Tugas + Pengumpulan + Hasil Audit */}
        <section className="space-y-6 lg:col-span-8">
          {selectedTask ? (
            <>
              <div className="clean-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-subtle pb-4">
                  <div>
                    <span className="text-xs font-semibold text-brand">
                      {selectedTask.taskType} • {selectedTask.difficulty}
                    </span>
                    <h2 className="mt-1 font-display text-2xl font-extrabold text-ink">
                      {selectedTask.title}
                    </h2>
                  </div>
                  {selectedTask.portfolioProject && (
                    <Link
                      href="/portfolio"
                      className="rounded-full bg-pastel-mintBg px-3.5 py-1.5 text-xs font-bold text-pastel-mintText"
                    >
                      Terbit di Portofolio ({selectedTask.portfolioProject.score}/100) →
                    </Link>
                  )}
                </div>

                <div className="mt-5 space-y-5 text-sm">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-brand">
                      Rumusan Masalah
                    </h3>
                    <p className="mt-1.5 leading-relaxed text-ink">
                      {selectedTask.problemStatement}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                      Konteks Dunia Nyata
                    </h3>
                    <p className="mt-1.5 leading-relaxed text-muted">
                      {selectedTask.realWorldContext}
                    </p>
                  </div>

                  {selectedTask.technicalConstraints?.length > 0 && (
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                        Batasan Teknis / Kreatif
                      </h3>
                      <ul className="mt-2 space-y-1.5 text-xs text-ink">
                        {selectedTask.technicalConstraints.map((c, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {Array.isArray(selectedTask.acceptanceCriteria) && (
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-brand">
                        Kriteria Penerimaan &amp; Rubrik (Lulus ≥ 80)
                      </h3>
                      <div className="mt-2 divide-y divide-subtle overflow-hidden rounded-2xl border border-subtle bg-surfaceSoft">
                        {selectedTask.acceptanceCriteria.map((ac, i) => (
                          <div key={i} className="flex items-start justify-between gap-4 p-3.5">
                            <div>
                              <p className="font-mono text-xs font-bold text-brand">{ac.id}</p>
                              <p className="mt-0.5 text-xs text-ink">{ac.criterion}</p>
                            </div>
                            <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-ink">
                              {ac.weight}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Form Pengumpulan */}
              <form onSubmit={handleSubmitWork} className="clean-card space-y-4 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-4">
                  <h3 className="font-display text-lg font-bold text-ink">
                    Kumpulkan Karya untuk Audit AI
                  </h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSubType("GITHUB_REPO")}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        subType === "GITHUB_REPO"
                          ? "bg-brand text-white"
                          : "bg-canvas text-muted hover:text-ink"
                      }`}
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      <span>Repo GitHub</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubType("RICH_TEXT")}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        subType === "RICH_TEXT"
                          ? "bg-brand text-white"
                          : "bg-canvas text-muted hover:text-ink"
                      }`}
                    >
                      <FileCode2 className="h-3.5 w-3.5" />
                      <span>Teks / Naskah</span>
                    </button>
                  </div>
                </div>

                {subType === "GITHUB_REPO" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-ink">
                        URL Repositori GitHub
                      </label>
                      <input
                        type="url"
                        required
                        value={githubRepoUrl}
                        onChange={(e) => setGithubRepoUrl(e.target.value)}
                        placeholder="https://github.com/username/proyek"
                        className="clean-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-ink">
                        URL Demo Langsung (Opsional)
                      </label>
                      <input
                        type="url"
                        value={liveDemoUrl}
                        onChange={(e) => setLiveDemoUrl(e.target.value)}
                        placeholder="https://demo.domainkamu.com"
                        className="clean-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-ink">
                    {subType === "GITHUB_REPO"
                      ? "Catatan Arsitektur untuk Auditor (Opsional)"
                      : "Isi Karya / Terjemahan / Naskah (Markdown)"}
                  </label>
                  <textarea
                    rows={subType === "RICH_TEXT" ? 8 : 3}
                    required={subType === "RICH_TEXT"}
                    value={contentMarkdown}
                    onChange={(e) => setContentMarkdown(e.target.value)}
                    placeholder={
                      subType === "GITHUB_REPO"
                        ? "Jelaskan keputusan arsitektur atau trade-off penting..."
                        : "Tulis atau tempel hasil karyamu dalam format Markdown..."
                    }
                    className="clean-input mt-1.5 w-full p-3.5 font-mono text-xs leading-relaxed"
                  />
                </div>

                {gradeError && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
                    {gradeError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={grading}
                  className="btn-primary px-6 py-2.5 text-xs"
                >
                  {grading
                    ? "Sedang Mengaudit dengan Gemini AI..."
                    : "Jalankan Audit Nilai Otomatis"}
                </button>
              </form>

              {/* Hasil Audit AI */}
              {latestSubmission && latestSubmission.status === "GRADED" && (
                <div className="clean-card p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-subtle pb-4">
                    <div className="flex items-center gap-3">
                      {latestSubmission.passed ? (
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-pastel-mintBg text-pastel-mintText">
                          <CheckCircle2 className="h-6 w-6" />
                        </div>
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
                          <AlertTriangle className="h-6 w-6" />
                        </div>
                      )}
                      <div>
                        <p className="text-xs font-semibold text-muted">
                          Hasil Penilaian Mentor AI
                        </p>
                        <h3 className="font-display text-xl font-bold text-ink">
                          {latestSubmission.passed
                            ? "LULUS — Terbit ke Portofolio"
                            : "PERLU REVISI — Ulasan SM-2 Dijadwalkan"}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={`rounded-2xl px-4 py-2 font-mono text-xl font-extrabold ${
                        latestSubmission.passed
                          ? "bg-pastel-mintBg text-pastel-mintText"
                          : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {latestSubmission.score}/100
                    </span>
                  </div>

                  {latestSubmission.aiCritique?.summary && (
                    <p className="mt-4 text-sm leading-relaxed text-ink">
                      {latestSubmission.aiCritique.summary}
                    </p>
                  )}

                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl bg-pastel-mintBg/50 p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-pastel-mintText">
                        Kelebihan
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs text-ink">
                        {latestSubmission.aiCritique?.strengths?.map((s, i) => (
                          <li key={i}>+ {s}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-2xl bg-rose-50 p-4">
                      <p className="text-xs font-bold uppercase tracking-wider text-rose-600">
                        Kekurangan &amp; Tips Keamanan/Optimasi
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs text-ink">
                        {latestSubmission.aiCritique?.flaws?.map((f, i) => (
                          <li key={i}>— {f}</li>
                        ))}
                        {latestSubmission.aiCritique?.securityAndOptimizationTips?.map(
                          (t, i) => (
                            <li key={`tip-${i}`} className="font-medium text-brand">
                              ★ {t}
                            </li>
                          )
                        )}
                      </ul>
                    </div>
                  </div>

                  {latestSubmission.revisionSteps &&
                    latestSubmission.revisionSteps.length > 0 && (
                      <div className="mt-5 border-t border-subtle pt-4">
                        <p className="text-xs font-bold uppercase tracking-wider text-brand">
                          Langkah Revisi yang Disarankan
                        </p>
                        <div className="mt-2 space-y-2">
                          {latestSubmission.revisionSteps.map((r, i) => (
                            <div
                              key={i}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surfaceSoft p-3 text-xs"
                            >
                              <div>
                                <span className="mr-2 rounded bg-rose-100 px-1.5 py-0.5 font-mono font-bold text-rose-700">
                                  {r.priority}
                                </span>
                                <span className="text-ink">{r.step}</span>
                              </div>
                              <span className="font-mono text-[11px] text-muted">
                                {r.file_or_section}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}
            </>
          ) : (
            <div className="clean-card p-10 text-center text-sm text-muted">
              Pilih proyek di sebelah kiri atau buat proyek baru di menu Perpustakaan.
            </div>
          )}

          {/* Pengaturan Penjadwal Adaptif SM-2 */}
          <section id="scheduler" className="clean-card p-6">
            <div className="border-b border-subtle pb-4">
              <p className="text-xs font-bold uppercase tracking-wider text-brand">
                Penjadwal Belajar Adaptif (SM-2) &amp; Integrasi n8n
              </p>
              <h3 className="mt-1 font-display text-xl font-bold text-ink">
                Kapasitas Jam Belajar &amp; Bobot Bidang
              </h3>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-[11px] font-semibold text-muted">
                  Jam/Hari (Kerja)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={weekdayHours}
                  onChange={(e) => setWeekdayHours(Number(e.target.value))}
                  className="clean-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted">
                  Jam/Hari (Akhir Pekan)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={weekendHours}
                  onChange={(e) => setWeekendHours(Number(e.target.value))}
                  className="clean-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted">
                  Bobot AI &amp; Sistem (%)
                </label>
                <input
                  type="number"
                  value={weightTech}
                  onChange={(e) => setWeightTech(Number(e.target.value))}
                  className="clean-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted">
                  Bobot Pemrograman (%)
                </label>
                <input
                  type="number"
                  value={weightLang}
                  onChange={(e) => setWeightLang(Number(e.target.value))}
                  className="clean-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-muted">
                  Bobot Framework &amp; DB (%)
                </label>
                <input
                  type="number"
                  value={weightCreative}
                  onChange={(e) => setWeightCreative(Number(e.target.value))}
                  className="clean-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-[11px] font-semibold text-muted">
                URL Webhook n8n (Sinkron Google Tasks / Kalender / WhatsApp / Telegram)
              </label>
              <input
                type="url"
                value={n8nUrl}
                onChange={(e) => setN8nUrl(e.target.value)}
                placeholder="https://n8n.domainkamu.com/webhook/nexus-daily-tasks"
                className="clean-input mt-1 w-full px-3.5 py-2 font-mono text-xs"
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => savePreferencesAndPlan("generate")}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Simpan &amp; Susun Jadwal</span>
              </button>
              <button
                type="button"
                onClick={() => savePreferencesAndPlan("reschedule_missed")}
                className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Jadwalkan Ulang Sesi Terlewat</span>
              </button>
              <button
                type="button"
                onClick={() => savePreferencesAndPlan("sync_n8n")}
                className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Kirim ke n8n</span>
              </button>
              {schedStatus && (
                <span className="text-xs font-semibold text-brand">{schedStatus}</span>
              )}
            </div>
          </section>
        </section>
      </div>
    </AppShell>
  );
}

export default function TasksPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-muted">Memuat konsol proyek...</div>
      }
    >
      <TasksWorkspace />
    </Suspense>
  );
}
