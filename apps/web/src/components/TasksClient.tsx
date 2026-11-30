"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  FolderGit2,
  GitBranch,
  Loader2,
  Terminal,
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

export type ProjectTaskItem = {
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
  status: string;
  submissions: Submission[];
  portfolioProject: { id: string; slug: string; score: number } | null;
};

export function TasksClient({
  initialTasks,
  ownerEmail,
  ownerName,
  verifiedCount = 0,
}: {
  initialTasks: ProjectTaskItem[];
  ownerEmail?: string | null;
  ownerName?: string | null;
  verifiedCount?: number;
}) {
  const searchParams = useSearchParams();
  const initialTaskId = searchParams.get("taskId");

  const [tasks, setTasks] = useState<ProjectTaskItem[]>(initialTasks);
  const [selectedTask, setSelectedTask] = useState<ProjectTaskItem | null>(
    () =>
      initialTasks.find((t) => t.id === initialTaskId) ?? initialTasks[0] ?? null
  );

  const [subType, setSubType] = useState<"GITHUB_REPO" | "RICH_TEXT">(
    "GITHUB_REPO"
  );
  const [githubRepoUrl, setGithubRepoUrl] = useState("");
  const [liveDemoUrl, setLiveDemoUrl] = useState("");
  const [contentMarkdown, setContentMarkdown] = useState("");
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [showGitGuide, setShowGitGuide] = useState(false);

  async function refreshTasks(preserveTaskId?: string | null) {
    const res = await fetch("/api/tasks");
    const data = await res.json();
    const taskList: ProjectTaskItem[] = data.tasks ?? [];
    setTasks(taskList);
    const targetId = preserveTaskId ?? selectedTask?.id ?? initialTaskId;
    const found = taskList.find((t) => t.id === targetId) ?? taskList[0] ?? null;
    setSelectedTask(found);
  }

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
      if (!res.ok) throw new Error(data.error || "Audit repo GitHub gagal");
      await refreshTasks(selectedTask.id);
    } catch (err) {
      setGradeError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat memeriksa repo"
      );
    } finally {
      setGrading(false);
    }
  }

  const latestSubmission = selectedTask?.submissions?.[0] ?? null;

  return (
    <AppShell
      ownerEmail={ownerEmail}
      ownerName={ownerName}
      verifiedCount={verifiedCount}
    >
      <div className="rounded-3xl border border-brand-tint bg-gradient-to-r from-[#EAF3FF] to-[#F6FAFF] p-5 sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-brand shadow-sm sm:text-xs">
          <FolderGit2 className="h-3.5 w-3.5" />
          <span>Pembuatan Tools Nyata &amp; Audit Repo GitHub</span>
        </span>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-ink sm:text-3xl">
          Proyek Tools &amp; Cek Kode GitHub
        </h1>
        <p className="mt-1 text-xs text-muted sm:text-sm">
          Bangun tools yang diberikan dari kursus, push ke repositori GitHub publik, lalu tempel linknya di sini untuk dicek AI. Nilai ≥ 80 otomatis masuk ke Portofolio!
        </p>
      </div>

      {tasks.length === 0 ? (
        <div className="clean-card mt-6 px-4 py-14 text-center">
          <p className="font-display text-lg font-bold text-ink">
            Belum Ada Proyek Tools
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            Cari topik di menu <strong className="text-ink">Cari &amp; Belajar</strong> terlebih dahulu. Setiap kursus otomatis menghasilkan 1 tantangan pembuatan tools nyata.
          </p>
          <Link href="/learn" className="btn-primary mt-5 inline-flex px-5 py-2.5 text-xs">
            Cari Topik Belajar →
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Mobile Project Switcher */}
          <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {tasks.map((task) => {
              const active = selectedTask?.id === task.id;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => setSelectedTask(task)}
                  className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? "border-brand bg-brand text-white"
                      : task.status === "PASSED"
                      ? "border-emerald-300 bg-pastel-mintBg text-pastel-mintText"
                      : "border-subtle bg-white text-ink"
                  }`}
                >
                  {task.title.length > 28
                    ? `${task.title.slice(0, 28)}…`
                    : task.title}
                </button>
              );
            })}
          </div>

          {/* Desktop Project List */}
          <aside className="clean-card hidden p-4 lg:col-span-4 lg:block">
            <div className="flex items-center justify-between border-b border-subtle pb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-muted">
                Daftar Proyek ({tasks.length})
              </span>
              <Link href="/learn" className="text-xs font-semibold text-brand hover:underline">
                + Cari Topik
              </Link>
            </div>

            <div className="mt-3 space-y-2.5">
              {tasks.map((task) => {
                const dom = DOMAIN_META[task.domain] ?? DOMAIN_META.SOFTWARE_AI;
                const active = selectedTask?.id === task.id;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setSelectedTask(task)}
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
                      Estimasi {formatMinutes(task.estimatedMinutes)}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Detail Proyek + Form GitHub + Hasil Audit */}
          <section className="min-w-0 space-y-6 lg:col-span-8">
            {selectedTask && (
              <>
                <div className="clean-card p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-subtle pb-4">
                    <div>
                      <span className="text-xs font-semibold text-brand">
                        {selectedTask.taskType} • {selectedTask.difficulty}
                      </span>
                      <h2 className="mt-1 font-display text-xl font-extrabold text-ink sm:text-2xl">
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
                        Tools yang Dibuat &amp; Panduan Teknis
                      </h3>
                      <p className="mt-1.5 whitespace-pre-line leading-relaxed text-ink">
                        {selectedTask.problemStatement}
                      </p>
                    </div>

                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                        Manfaat untuk Kerja / Peluang Usaha
                      </h3>
                      <p className="mt-1.5 leading-relaxed text-muted">
                        {selectedTask.realWorldContext}
                      </p>
                    </div>

                    {selectedTask.technicalConstraints?.length > 0 && (
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                          Syarat Teknis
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
                          Kriteria Penilaian (Lulus ≥ 80)
                        </h3>
                        <div className="mt-2 divide-y divide-subtle overflow-hidden rounded-2xl border border-subtle bg-surfaceSoft">
                          {selectedTask.acceptanceCriteria.map((ac, i) => (
                            <div
                              key={i}
                              className="flex items-start justify-between gap-3 p-3.5"
                            >
                              <div>
                                <p className="font-mono text-xs font-bold text-brand">
                                  {ac.id}
                                </p>
                                <p className="mt-0.5 text-xs text-ink">{ac.criterion}</p>
                              </div>
                              <span className="shrink-0 rounded-full bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-ink">
                                {ac.weight}%
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Form Kirim Link GitHub untuk Dicek AI */}
                <form onSubmit={handleSubmitWork} className="clean-card space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-ink">
                        Cek Proyek GitHub dengan AI
                      </h3>
                      <p className="text-xs text-muted">
                        Tempel URL repositori GitHub publik untuk diaudit otomatis.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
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
                        <span>Catatan/Kode</span>
                      </button>
                    </div>
                  </div>

                  {subType === "GITHUB_REPO" && (
                    <>
                      <div className="rounded-2xl border border-subtle bg-surfaceSoft p-3.5">
                        <button
                          type="button"
                          onClick={() => setShowGitGuide((v) => !v)}
                          className="flex w-full items-center justify-between text-xs font-semibold text-brand"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Terminal className="h-3.5 w-3.5" />
                            <span>Panduan singkat cara push proyek ke GitHub</span>
                          </span>
                          <span>{showGitGuide ? "Tutup" : "Lihat"}</span>
                        </button>
                        {showGitGuide && (
                          <pre className="mt-2.5 overflow-x-auto rounded-xl bg-slate-900 p-3 font-mono text-[11px] leading-5 text-slate-100">
{`git init
git add .
git commit -m "build: ${selectedTask.title}"
git branch -M main
git remote add origin https://github.com/USERNAME/NAMA-REPO.git
git push -u origin main`}
                          </pre>
                        )}
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-semibold text-ink">
                            URL Repositori GitHub (Publik)
                          </label>
                          <input
                            type="url"
                            required
                            value={githubRepoUrl}
                            onChange={(e) => setGithubRepoUrl(e.target.value)}
                            placeholder="https://github.com/username/nama-repo"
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
                            placeholder="https://demo-kamu.vercel.app"
                            className="clean-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-ink">
                      {subType === "GITHUB_REPO"
                        ? "Catatan Tambahan untuk Auditor (Opsional)"
                        : "Tempel Kode / Dokumentasi Karya (Markdown)"}
                    </label>
                    <textarea
                      rows={subType === "RICH_TEXT" ? 8 : 2}
                      required={subType === "RICH_TEXT"}
                      value={contentMarkdown}
                      onChange={(e) => setContentMarkdown(e.target.value)}
                      placeholder={
                        subType === "GITHUB_REPO"
                          ? "Misal: Cara menjalankan tools, fitur unggulan yang dibuat..."
                          : "Tempel dokumentasi/kode hasil karyamu di sini..."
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
                    className="btn-primary inline-flex w-full items-center justify-center gap-2 px-6 py-3 text-xs sm:w-auto"
                  >
                    {grading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Membaca &amp; Mengaudit Repo GitHub...</span>
                      </>
                    ) : (
                      <span>Cek &amp; Nilai Repo GitHub</span>
                    )}
                  </button>
                </form>

                {/* Hasil Audit AI */}
                {latestSubmission && latestSubmission.status === "GRADED" && (
                  <div className="clean-card p-5 sm:p-6">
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
                            Hasil Pemeriksaan GitHub
                          </p>
                          <h3 className="font-display text-lg font-bold text-ink sm:text-xl">
                            {latestSubmission.passed
                              ? "LULUS — Masuk ke Portofolio!"
                              : "PERLU PERBAIKAN — Cek Catatan di Bawah"}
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
                          Temuan &amp; Tips Keamanan/Optimasi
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
                            Langkah Perbaikan yang Disarankan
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

                    {latestSubmission.passed && (
                      <div className="mt-5 border-t border-subtle pt-4">
                        <Link
                          href="/portfolio"
                          className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs"
                        >
                          <span>Lihat Bukti Karya di Portofolio →</span>
                        </Link>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
