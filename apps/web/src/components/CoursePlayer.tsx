"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  FolderGit2,
  GraduationCap,
  HelpCircle,
  Loader2,
  XCircle,
} from "lucide-react";
import { DOMAIN_META } from "@/lib/utils";

export type QuizQuestion = {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type CourseModuleItem = {
  // New interactive tutorial session shape
  sessionNumber?: number;
  title: string;
  estimatedMinutes?: number;
  objectives?: string[];
  tutorialMarkdown?: string;
  keyTakeaways?: string[];
  quiz?: QuizQuestion[];
  userAnswers?: number[];
  quizScore?: number;
  completed?: boolean;
  // Legacy syllabus shape fallback
  moduleNumber?: number;
  keyDeliverable?: string;
};

export type CourseSyllabus = {
  id: string;
  title: string;
  domain: keyof typeof DOMAIN_META;
  targetLevel: string;
  description: string;
  modules: CourseModuleItem[];
  createdAt: string;
  tasks: Array<{
    id: string;
    title: string;
    taskType: string;
    difficulty: string;
    status: string;
    estimatedMinutes: number;
  }>;
};

function renderInlineMarkdown(text: string): React.ReactNode[] {
  // Split inline code `...` and bold **...**
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-surfaceSoft px-1.5 py-0.5 font-mono text-[12px] text-brand"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function MarkdownTutorial({ content }: { content: string }) {
  const blocks = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-4 text-sm leading-7 text-ink/90">
      {blocks.map((block, bIdx) => {
        if (block.startsWith("```")) {
          const lines = block.split(/\r?\n/);
          const lang = lines[0].replace("```", "").trim();
          const code = lines.slice(1, lines[lines.length - 1] === "```" ? -1 : undefined).join("\n");
          return (
            <div key={bIdx} className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
              {lang && (
                <div className="border-b border-slate-800 px-4 py-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  {lang}
                </div>
              )}
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-6 text-slate-100">
                <code>{code}</code>
              </pre>
            </div>
          );
        }

        const lines = block.split(/\r?\n/);
        return (
          <div key={bIdx} className="space-y-2.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return null;

              if (trimmed.startsWith("### ")) {
                return (
                  <h4 key={lIdx} className="mt-4 font-display text-base font-bold text-ink">
                    {renderInlineMarkdown(trimmed.slice(4))}
                  </h4>
                );
              }
              if (trimmed.startsWith("## ")) {
                return (
                  <h3 key={lIdx} className="mt-5 border-b border-subtle pb-1.5 font-display text-lg font-extrabold text-brand">
                    {renderInlineMarkdown(trimmed.slice(3))}
                  </h3>
                );
              }
              if (trimmed.startsWith("# ")) {
                return (
                  <h2 key={lIdx} className="mt-5 font-display text-xl font-extrabold text-ink">
                    {renderInlineMarkdown(trimmed.slice(2))}
                  </h2>
                );
              }
              if (/^[-*]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex items-start gap-2.5 pl-1">
                    <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                    <span>{renderInlineMarkdown(trimmed.replace(/^[-*]\s+/, ""))}</span>
                  </div>
                );
              }
              if (/^\d+\.\s+/.test(trimmed)) {
                const match = trimmed.match(/^(\d+\.)\s+(.*)$/);
                return (
                  <div key={lIdx} className="flex items-start gap-2 pl-1">
                    <span className="font-mono text-xs font-bold text-brand">
                      {match?.[1]}
                    </span>
                    <span>{renderInlineMarkdown(match?.[2] ?? trimmed)}</span>
                  </div>
                );
              }
              return <p key={lIdx}>{renderInlineMarkdown(trimmed)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

const OPTION_LETTERS = ["A", "B", "C", "D"];

export function CoursePlayer({
  syllabi,
  selectedSyllabusId,
  onSelectSyllabus,
  onSyllabusUpdated,
}: {
  syllabi: CourseSyllabus[];
  selectedSyllabusId: string | null;
  onSelectSyllabus: (id: string) => void;
  onSyllabusUpdated: (updated: CourseSyllabus) => void;
}) {
  const activeCourse =
    syllabi.find((s) => s.id === selectedSyllabusId) ?? syllabi[0] ?? null;

  const sessions = activeCourse?.modules ?? [];
  const [activeSessionIdx, setActiveSessionIdx] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState<Record<number, number>>({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  const currentSession = sessions[activeSessionIdx] ?? null;
  const sessionNum =
    currentSession?.sessionNumber ?? currentSession?.moduleNumber ?? activeSessionIdx + 1;

  useEffect(() => {
    setActiveSessionIdx(0);
    setDraftAnswers({});
    setQuizError(null);
  }, [activeCourse?.id]);

  useEffect(() => {
    if (!currentSession) return;
    const saved = currentSession.userAnswers ?? [];
    const next: Record<number, number> = {};
    saved.forEach((ans, idx) => {
      if (typeof ans === "number" && ans >= 0) next[idx] = ans;
    });
    setDraftAnswers(next);
    setQuizError(null);
  }, [activeCourse?.id, activeSessionIdx, currentSession]);

  if (!activeCourse) {
    return (
      <div className="clean-card px-4 py-14 text-center text-muted">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
          <GraduationCap className="h-7 w-7" />
        </div>
        <p className="mt-4 font-display text-lg font-bold text-ink">
          Belum Ada Kursus Aktif
        </p>
        <p className="mx-auto mt-1 max-w-md text-xs text-muted">
          Ketik topik di kotak pencarian di atas (atau pilih salah satu topik cepat) lalu klik{" "}
          <strong className="text-ink">Carikan Materi &amp; Buat Kursus</strong>.
        </p>
      </div>
    );
  }

  const quizList = currentSession?.quiz ?? [];
  const isQuizSubmitted = Boolean(currentSession?.completed);
  const completedCount = sessions.filter((s) => s.completed).length;

  const webLinks: Array<{ title: string; url: string }> = [];
  if (activeCourse.description) {
    const linkLines = activeCourse.description.match(/^- .+?: https?:\/\/\S+/gm) ?? [];
    for (const ln of linkLines) {
      const m = ln.match(/^- (.+?):\s*(https?:\/\/\S+)$/);
      if (m) webLinks.push({ title: m[1].trim(), url: m[2].trim() });
    }
  }

  async function handleSubmitQuiz() {
    if (!activeCourse || !currentSession || quizList.length === 0) return;

    const answersArray = quizList.map((_, idx) => draftAnswers[idx] ?? -1);
    if (answersArray.some((a) => a < 0)) {
      setQuizError("Jawab semua soal pilihan ganda terlebih dahulu sebelum memeriksa.");
      return;
    }

    setSubmittingQuiz(true);
    setQuizError(null);
    try {
      const res = await fetch("/api/syllabus", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          syllabusId: activeCourse.id,
          sessionNumber: sessionNum,
          answers: answersArray,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan jawaban kuis");
      if (data.syllabus) {
        onSyllabusUpdated(data.syllabus);
      }
    } catch (err) {
      setQuizError(
        err instanceof Error ? err.message : "Gagal memeriksa jawaban kuis"
      );
    } finally {
      setSubmittingQuiz(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Navigasi Ringkas Khusus HP (Agar langsung bisa ganti kursus & sesi tanpa scroll panjang) */}
      <div className="space-y-3 lg:hidden">
        {syllabi.length > 1 && (
          <select
            value={activeCourse.id}
            onChange={(e) => onSelectSyllabus(e.target.value)}
            className="clean-input w-full bg-white px-3.5 py-2.5 text-sm font-semibold"
          >
            {syllabi.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        )}

        <div className="flex gap-2 overflow-x-auto pb-1">
          {sessions.map((sess, idx) => {
            const num = sess.sessionNumber ?? sess.moduleNumber ?? idx + 1;
            const isCurrent = idx === activeSessionIdx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveSessionIdx(idx)}
                className={`shrink-0 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                  isCurrent
                    ? "border-brand bg-brand text-white"
                    : sess.completed
                    ? "border-emerald-300 bg-pastel-mintBg text-pastel-mintText"
                    : "border-subtle bg-white text-ink"
                }`}
              >
                {sess.completed ? "✓ " : ""}Sesi {num}
              </button>
            );
          })}
          {activeCourse.tasks?.[0] && (
            <Link
              href={`/tasks?taskId=${activeCourse.tasks[0].id}`}
              className="shrink-0 rounded-full border border-brand-tint bg-brand-soft px-3.5 py-2 text-xs font-bold text-brand"
            >
              Proyek Tools →
            </Link>
          )}
        </div>
      </div>

      {/* Sidebar Kursus & Navigasi Sesi (Desktop) */}
      <aside className="hidden space-y-4 lg:col-span-4 lg:block">
        <div className="clean-card p-4">
          <p className="border-b border-subtle pb-3 text-xs font-bold uppercase tracking-wider text-muted">
            Daftar Kursus ({syllabi.length})
          </p>
          <div className="mt-3 space-y-2">
            {syllabi.map((course) => {
              const isSelected = course.id === activeCourse.id;
              const dom = DOMAIN_META[course.domain] ?? DOMAIN_META.SOFTWARE_AI;
              const done = (course.modules ?? []).filter((m) => m.completed).length;
              const total = (course.modules ?? []).length;

              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => onSelectSyllabus(course.id)}
                  className={`block w-full rounded-2xl border p-3.5 text-left transition ${
                    isSelected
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
                    <span className="text-[11px] font-semibold text-muted">
                      {done}/{total} Sesi
                    </span>
                  </div>
                  <p className="mt-2 font-display text-sm font-bold text-ink">
                    {course.title}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Stepper Sesi Kursus Aktif */}
        <div className="clean-card p-4">
          <div className="flex items-center justify-between border-b border-subtle pb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">
              Alur Sesi Belajar
            </span>
            <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
              {completedCount}/{sessions.length} Selesai
            </span>
          </div>

          <div className="mt-3 space-y-2">
            {sessions.map((sess, idx) => {
              const num = sess.sessionNumber ?? sess.moduleNumber ?? idx + 1;
              const isCurrent = idx === activeSessionIdx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveSessionIdx(idx)}
                  className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${
                    isCurrent
                      ? "border-brand bg-brand-soft/50"
                      : "border-subtle bg-white hover:border-brand/30"
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      sess.completed
                        ? "bg-pastel-mintBg text-pastel-mintText"
                        : isCurrent
                        ? "bg-brand text-white"
                        : "bg-surfaceSoft text-muted"
                    }`}
                  >
                    {sess.completed ? "✓" : num}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-ink">
                      Sesi {num}: {sess.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                      {sess.estimatedMinutes && (
                        <span>{sess.estimatedMinutes} mnt</span>
                      )}
                      {typeof sess.quizScore === "number" && (
                        <span className="rounded-full bg-pastel-mintBg px-2 py-0.5 font-semibold text-pastel-mintText">
                          Kuis: {sess.quizScore}%
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Proyek Akhir di Bagian Paling Akhir */}
            {activeCourse.tasks && activeCourse.tasks.length > 0 && (
              <div className="mt-3 rounded-2xl border border-brand-tint bg-gradient-to-br from-[#F0F7FF] to-[#FFFFFF] p-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-brand">
                  <FolderGit2 className="h-4 w-4" />
                  <span>Output Proyek Akhir</span>
                </div>
                {activeCourse.tasks.map((task) => (
                  <div key={task.id} className="mt-2">
                    <p className="text-xs font-bold text-ink">{task.title}</p>
                    <Link
                      href={`/tasks?taskId=${task.id}`}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                    >
                      <span>Buka Panduan Proyek &amp; Kumpulkan</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Konten Tutorial Sesi + Kuis Pilihan Ganda */}
      <article className="clean-card min-w-0 p-4 sm:p-8 lg:col-span-8">
        {currentSession ? (
          <div>
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-subtle pb-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
                    Sesi {sessionNum} dari {sessions.length}
                  </span>
                  {currentSession.estimatedMinutes && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-surfaceSoft px-3 py-1 text-xs font-semibold text-muted">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{currentSession.estimatedMinutes} menit</span>
                    </span>
                  )}
                  {currentSession.completed && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-pastel-mintBg px-3 py-1 text-xs font-bold text-pastel-mintText">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Sesi Selesai ({currentSession.quizScore ?? 100}%)</span>
                    </span>
                  )}
                </div>
                <h2 className="mt-3 font-display text-xl font-extrabold text-ink sm:text-2xl">
                  {currentSession.title}
                </h2>
                <p className="mt-1 text-xs text-muted">{activeCourse.title}</p>
                {webLinks.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-muted">
                      Referensi:
                    </span>
                    {webLinks.slice(0, 4).map((wl, i) => (
                      <a
                        key={i}
                        href={wl.url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full border border-subtle bg-surfaceSoft px-2.5 py-0.5 text-[11px] font-medium text-brand hover:border-brand/40"
                      >
                        {wl.title.length > 26 ? `${wl.title.slice(0, 26)}…` : wl.title} ↗
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Tujuan Belajar */}
            {currentSession.objectives && currentSession.objectives.length > 0 && (
              <div className="mt-5 rounded-2xl border border-brand-tint bg-[#F6FAFF] p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand">
                  <BookOpenCheck className="h-4 w-4" />
                  <span>Target Pemahaman Sesi Ini</span>
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs text-ink">
                  {currentSession.objectives.map((obj, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                      <span>{obj}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Materi Tutorial Full */}
            <section className="mt-6">
              {currentSession.tutorialMarkdown ? (
                <MarkdownTutorial content={currentSession.tutorialMarkdown} />
              ) : (
                <div className="rounded-2xl bg-surfaceSoft p-4 text-sm text-muted">
                  <p className="font-semibold text-ink">Ringkasan Modul:</p>
                  <p className="mt-1">
                    {currentSession.keyDeliverable || activeCourse.description}
                  </p>
                </div>
              )}
            </section>

            {/* Poin Inti Sesi */}
            {currentSession.keyTakeaways && currentSession.keyTakeaways.length > 0 && (
              <section className="mt-7 rounded-2xl border border-subtle bg-surfaceSoft p-4">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink">
                  Intisari Sesi {sessionNum}
                </h3>
                <ul className="mt-2.5 space-y-1.5 text-xs text-muted">
                  {currentSession.keyTakeaways.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-pastel-mintText" />
                      <span className="text-ink/90">{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Kuis Akhir Sesi (Pilihan Ganda) */}
            {quizList.length > 0 && (
              <section className="mt-8 border-t border-subtle pt-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-pastel-amberBg px-3 py-1 text-xs font-bold text-pastel-amberText">
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Evaluasi Akhir Sesi {sessionNum} (Pilihan Ganda)</span>
                    </span>
                    <h3 className="mt-2 font-display text-lg font-extrabold text-ink">
                      Uji Pemahaman Materi
                    </h3>
                  </div>

                  {isQuizSubmitted && (
                    <div className="inline-flex items-center gap-2 rounded-2xl bg-pastel-mintBg px-4 py-2 text-xs font-bold text-pastel-mintText">
                      <Award className="h-4 w-4" />
                      <span>Skor Kamu: {currentSession.quizScore ?? 0}%</span>
                    </div>
                  )}
                </div>

                <div className="mt-5 space-y-5">
                  {quizList.map((q, qIdx) => {
                    const chosen = draftAnswers[qIdx];
                    return (
                      <div
                        key={q.id || qIdx}
                        className="rounded-2xl border border-subtle bg-surfaceSoft p-4"
                      >
                        <p className="text-sm font-bold text-ink">
                          {qIdx + 1}. {q.question}
                        </p>

                        <div className="mt-3 grid gap-2">
                          {q.options.map((opt, optIdx) => {
                            const selected = chosen === optIdx;
                            const isCorrectOption = optIdx === q.correctIndex;

                            let optionCls =
                              "border-subtle bg-white text-ink hover:border-brand/40";
                            if (isQuizSubmitted) {
                              if (isCorrectOption) {
                                optionCls =
                                  "border-emerald-400 bg-emerald-50 text-emerald-900 font-semibold";
                              } else if (selected && !isCorrectOption) {
                                optionCls =
                                  "border-rose-300 bg-rose-50 text-rose-800";
                              }
                            } else if (selected) {
                              optionCls =
                                "border-brand bg-brand-soft text-brand font-semibold";
                            }

                            return (
                              <button
                                key={optIdx}
                                type="button"
                                onClick={() =>
                                  setDraftAnswers((prev) => ({
                                    ...prev,
                                    [qIdx]: optIdx,
                                  }))
                                }
                                className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${optionCls}`}
                              >
                                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold">
                                  {OPTION_LETTERS[optIdx] ?? optIdx + 1}
                                </span>
                                <span className="flex-1 leading-5">{opt}</span>
                                {isQuizSubmitted && isCorrectOption && (
                                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                )}
                                {isQuizSubmitted && selected && !isCorrectOption && (
                                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {isQuizSubmitted && (
                          <div className="mt-3 rounded-xl bg-white p-3 text-xs text-muted">
                            <strong className="text-ink">Pembahasan: </strong>
                            {q.explanation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {quizError && (
                  <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                    {quizError}
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    disabled={submittingQuiz}
                    className="btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs"
                  >
                    {submittingQuiz ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Memeriksa Jawaban...</span>
                      </>
                    ) : (
                      <span>
                        {isQuizSubmitted
                          ? "Perbarui & Cek Ulang Jawaban"
                          : "Periksa Jawaban & Selesaikan Sesi"}
                      </span>
                    )}
                  </button>

                  {activeSessionIdx < sessions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setActiveSessionIdx((i) => i + 1)}
                      className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs"
                    >
                      <span>Lanjut ke Sesi {sessionNum + 1}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    activeCourse.tasks?.[0] && (
                      <Link
                        href={`/tasks?taskId=${activeCourse.tasks[0].id}`}
                        className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-brand"
                      >
                        <FolderGit2 className="h-3.5 w-3.5" />
                        <span>Kerjakan Proyek Akhir</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )
                  )}
                </div>
              </section>
            )}
          </div>
        ) : (
          <p className="py-12 text-center text-sm text-muted">
            Pilih sesi di sebelah kiri untuk mulai membaca materi tutorial.
          </p>
        )}
      </article>
    </div>
  );
}
