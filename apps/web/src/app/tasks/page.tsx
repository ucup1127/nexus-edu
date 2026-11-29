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
import { DOMAIN_META, formatMinutes } from "@/lib/utils";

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
    dimensions?: Array<{ name: string; max_points?: number; maxPoints?: number; description: string }>;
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

  // Submission state
  const [subType, setSubType] = useState<"GITHUB_REPO" | "RICH_TEXT">("GITHUB_REPO");
  const [githubRepoUrl, setGithubRepoUrl] = useState("");
  const [liveDemoUrl, setLiveDemoUrl] = useState("");
  const [contentMarkdown, setContentMarkdown] = useState("");
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);

  // Scheduler preferences state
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
      setSubType(found.taskType === "CODING_GITHUB" || found.taskType === "CAPSTONE" ? "GITHUB_REPO" : "RICH_TEXT");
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
      if (!res.ok) throw new Error(data.error || "Auto-grading failed");
      await loadAll(selectedTask.id);
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : "Error submitting work");
    } finally {
      setGrading(false);
    }
  }

  async function savePreferencesAndPlan(action?: "generate" | "reschedule_missed" | "sync_n8n") {
    setSchedStatus("Saving...");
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
      if (!patchRes.ok) throw new Error("Failed to save preferences");

      if (action) {
        const actRes = await fetch("/api/schedule", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        const actData = await actRes.json();
        if (!actRes.ok) throw new Error(actData.error || "Scheduler action failed");
        setSchedStatus(
          action === "generate"
            ? `Preferences saved & ${actData.createdCount} sessions generated.`
            : action === "reschedule_missed"
            ? `Rescheduled ${actData.rescheduledCount} missed sessions.`
            : actData.dispatched
            ? `Dispatched ${actData.count} sessions to n8n.`
            : actData.reason || "n8n sync skipped."
        );
      } else {
        setSchedStatus("Preferences updated.");
      }
    } catch (err) {
      setSchedStatus(err instanceof Error ? err.message : "Scheduler error");
    }
  }

  const latestSubmission = selectedTask?.submissions?.[0] ?? null;

  return (
    <AppShell>
      <div className="border-b border-rule pb-6">
        <p className="font-mono text-xs uppercase tracking-widest text-brass">
          Module 04 &amp; 05 / GitHub Auto-Grader &amp; SM-2 Adaptive Scheduler
        </p>
        <h1 className="mt-1 font-serif text-4xl">
          AI Mentor Console &amp; Submission Audit
        </h1>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        {/* Left Task List */}
        <aside className="editorial-card p-4 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-rule pb-3">
            <span className="font-mono text-xs uppercase tracking-widest text-vellum">
              Project Briefs ({tasks.length})
            </span>
            <Link href="/learn" className="font-mono text-[11px] text-brass hover:underline">
              + Forge More
            </Link>
          </div>

          <div className="mt-3 space-y-2">
            {tasks.length === 0 ? (
              <p className="py-6 text-center text-sm text-vellum">
                No tasks generated yet. Visit{" "}
                <Link href="/learn" className="text-brass underline">
                  Library &amp; Mentor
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
                    className={`block w-full border p-3.5 text-left transition-colors ${
                      active ? "border-brass bg-slateink" : "border-rule bg-obsidian hover:border-vellum/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={`border px-1.5 py-0.5 font-mono text-[10px] ${dom.accent}`}>
                        {dom.short}
                      </span>
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          task.status === "PASSED"
                            ? "text-verdigris"
                            : task.status === "REMEDIAL"
                            ? "text-crimson"
                            : "text-vellum"
                        }`}
                      >
                        {task.status}
                      </span>
                    </div>
                    <p className="mt-2 font-serif text-base text-parchment">{task.title}</p>
                    <p className="mt-1 font-mono text-[10px] text-vellum">
                      {task.difficulty} · {formatMinutes(task.estimatedMinutes)} · SM-2 {task.sm2IntervalDays}d
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Brief + Submission + AI Audit */}
        <section className="space-y-6 lg:col-span-8">
          {selectedTask ? (
            <>
              <div className="editorial-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-4">
                  <div>
                    <span className="font-mono text-[11px] uppercase tracking-widest text-brass">
                      {selectedTask.taskType} · {selectedTask.difficulty}
                    </span>
                    <h2 className="mt-1 font-serif text-3xl text-parchment">
                      {selectedTask.title}
                    </h2>
                  </div>
                  {selectedTask.portfolioProject && (
                    <Link
                      href="/portfolio"
                      className="border border-verdigris bg-verdigris/15 px-3 py-1.5 font-mono text-xs uppercase text-verdigris"
                    >
                      Published in Folio ({selectedTask.portfolioProject.score}/100) →
                    </Link>
                  )}
                </div>

                <div className="mt-5 space-y-5 text-sm">
                  <div>
                    <h3 className="font-mono text-xs uppercase tracking-widest text-brass">
                      Problem Statement
                    </h3>
                    <p className="mt-1.5 leading-relaxed text-parchment/90">
                      {selectedTask.problemStatement}
                    </p>
                  </div>

                  <div>
                    <h3 className="font-mono text-xs uppercase tracking-widest text-vellum">
                      Real-World Context
                    </h3>
                    <p className="mt-1.5 leading-relaxed text-vellum">
                      {selectedTask.realWorldContext}
                    </p>
                  </div>

                  {selectedTask.technicalConstraints?.length > 0 && (
                    <div>
                      <h3 className="font-mono text-xs uppercase tracking-widest text-vellum">
                        Technical / Creative Constraints
                      </h3>
                      <ul className="mt-2 space-y-1 text-xs text-parchment">
                        {selectedTask.technicalConstraints.map((c, i) => (
                          <li key={i} className="font-mono">
                            — {c}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {Array.isArray(selectedTask.acceptanceCriteria) && (
                    <div>
                      <h3 className="font-mono text-xs uppercase tracking-widest text-brass">
                        Acceptance Criteria &amp; Rubric (Pass ≥ 80)
                      </h3>
                      <div className="mt-2 divide-y divide-rule border border-rule bg-obsidian">
                        {selectedTask.acceptanceCriteria.map((ac, i) => (
                          <div key={i} className="flex items-start justify-between gap-4 p-3">
                            <div>
                              <p className="font-mono text-xs text-brass">{ac.id}</p>
                              <p className="mt-0.5 text-xs text-parchment">{ac.criterion}</p>
                            </div>
                            <span className="font-mono text-xs text-vellum">{ac.weight}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Submission Form */}
              <form onSubmit={handleSubmitWork} className="editorial-card space-y-4 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
                  <h3 className="font-serif text-2xl">Submit Deliverable for AI Audit</h3>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSubType("GITHUB_REPO")}
                      className={`flex items-center gap-1.5 border px-3 py-1.5 font-mono text-xs uppercase ${
                        subType === "GITHUB_REPO"
                          ? "border-brass bg-brass/15 text-brass"
                          : "border-rule text-vellum"
                      }`}
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                      <span>GitHub Repo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubType("RICH_TEXT")}
                      className={`flex items-center gap-1.5 border px-3 py-1.5 font-mono text-xs uppercase ${
                        subType === "RICH_TEXT"
                          ? "border-brass bg-brass/15 text-brass"
                          : "border-rule text-vellum"
                      }`}
                    >
                      <FileCode2 className="h-3.5 w-3.5" />
                      <span>Markdown / Script</span>
                    </button>
                  </div>
                </div>

                {subType === "GITHUB_REPO" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block font-mono text-xs uppercase text-vellum">
                        GitHub Repository URL
                      </label>
                      <input
                        type="url"
                        required
                        value={githubRepoUrl}
                        onChange={(e) => setGithubRepoUrl(e.target.value)}
                        placeholder="https://github.com/username/project-repo"
                        className="editorial-input mt-1 w-full px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block font-mono text-xs uppercase text-vellum">
                        Live Demo URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={liveDemoUrl}
                        onChange={(e) => setLiveDemoUrl(e.target.value)}
                        placeholder="https://demo.yourdomain.com"
                        className="editorial-input mt-1 w-full px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block font-mono text-xs uppercase text-vellum">
                    {subType === "GITHUB_REPO"
                      ? "Architecture Notes / Context for Grader (Optional)"
                      : "Rich Text / Translation / Creative Script (Markdown)"}
                  </label>
                  <textarea
                    rows={subType === "RICH_TEXT" ? 8 : 3}
                    required={subType === "RICH_TEXT"}
                    value={contentMarkdown}
                    onChange={(e) => setContentMarkdown(e.target.value)}
                    placeholder={
                      subType === "GITHUB_REPO"
                        ? "Summarize key design decisions or trade-offs..."
                        : "Write or paste your full deliverable in Markdown..."
                    }
                    className="editorial-input mt-1 w-full p-3 font-mono text-xs leading-relaxed"
                  />
                </div>

                {gradeError && (
                  <div className="border border-crimson/60 bg-crimson/10 p-3 font-mono text-xs text-crimson">
                    {gradeError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={grading}
                  className="btn-brass px-5 py-2.5 font-mono text-xs uppercase tracking-widest"
                >
                  {grading
                    ? "Auditing Codebase / Artifact with Gemini..."
                    : "Run AI Auto-Grader"}
                </button>
              </form>

              {/* Latest AI Grading Report */}
              {latestSubmission && latestSubmission.status === "GRADED" && (
                <div className="editorial-card p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-4">
                    <div className="flex items-center gap-3">
                      {latestSubmission.passed ? (
                        <CheckCircle2 className="h-6 w-6 text-verdigris" />
                      ) : (
                        <AlertTriangle className="h-6 w-6 text-crimson" />
                      )}
                      <div>
                        <p className="font-mono text-xs uppercase tracking-widest text-vellum">
                          AI Audit Verdict
                        </p>
                        <h3 className="font-serif text-2xl">
                          {latestSubmission.passed ? "PASSED — Exported to Portfolio" : "REMEDIAL — SM-2 Review Scheduled"}
                        </h3>
                      </div>
                    </div>
                    <span
                      className={`border px-4 py-2 font-mono text-xl ${
                        latestSubmission.passed
                          ? "border-verdigris bg-verdigris/15 text-verdigris"
                          : "border-crimson bg-crimson/15 text-crimson"
                      }`}
                    >
                      {latestSubmission.score}/100
                    </span>
                  </div>

                  {latestSubmission.aiCritique?.summary && (
                    <p className="mt-4 text-sm leading-relaxed text-parchment">
                      {latestSubmission.aiCritique.summary}
                    </p>
                  )}

                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    <div className="border border-rule bg-obsidian p-4">
                      <p className="font-mono text-xs uppercase text-verdigris">Strengths</p>
                      <ul className="mt-2 space-y-1.5 text-xs text-vellum">
                        {latestSubmission.aiCritique?.strengths?.map((s, i) => (
                          <li key={i}>+ {s}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="border border-rule bg-obsidian p-4">
                      <p className="font-mono text-xs uppercase text-crimson">
                        Flaws &amp; Security/Perf Tips
                      </p>
                      <ul className="mt-2 space-y-1.5 text-xs text-vellum">
                        {latestSubmission.aiCritique?.flaws?.map((f, i) => (
                          <li key={i}>— {f}</li>
                        ))}
                        {latestSubmission.aiCritique?.securityAndOptimizationTips?.map((t, i) => (
                          <li key={`tip-${i}`} className="text-brass">
                            * {t}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {latestSubmission.revisionSteps && latestSubmission.revisionSteps.length > 0 && (
                    <div className="mt-5 border-t border-rule pt-4">
                      <p className="font-mono text-xs uppercase tracking-widest text-brass">
                        Actionable Revision Steps
                      </p>
                      <div className="mt-2 space-y-2">
                        {latestSubmission.revisionSteps.map((r, i) => (
                          <div
                            key={i}
                            className="flex flex-wrap items-center justify-between gap-2 border border-rule bg-obsidian p-3 text-xs"
                          >
                            <div>
                              <span className="mr-2 font-mono text-crimson">[{r.priority}]</span>
                              <span className="text-parchment">{r.step}</span>
                            </div>
                            <span className="font-mono text-[11px] text-vellum">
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
            <div className="editorial-card p-10 text-center text-vellum">
              Select a project task on the left or generate one in Library &amp; Mentor.
            </div>
          )}

          {/* Adaptive Scheduler Configuration */}
          <section id="scheduler" className="editorial-panel p-6">
            <div className="border-b border-rule pb-4">
              <p className="font-mono text-xs uppercase tracking-widest text-brass">
                Module 05 / Adaptive SM-2 Scheduler &amp; n8n Sync
              </p>
              <h3 className="mt-1 font-serif text-2xl">
                Capacity, Domain Weighting &amp; Webhook Hooks
              </h3>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block font-mono text-[11px] uppercase text-vellum">
                  Weekday Hrs/Day
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={weekdayHours}
                  onChange={(e) => setWeekdayHours(Number(e.target.value))}
                  className="editorial-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-vellum">
                  Weekend Hrs/Day
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={weekendHours}
                  onChange={(e) => setWeekendHours(Number(e.target.value))}
                  className="editorial-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-vellum">
                  Tech Weight %
                </label>
                <input
                  type="number"
                  value={weightTech}
                  onChange={(e) => setWeightTech(Number(e.target.value))}
                  className="editorial-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-vellum">
                  Language %
                </label>
                <input
                  type="number"
                  value={weightLang}
                  onChange={(e) => setWeightLang(Number(e.target.value))}
                  className="editorial-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase text-vellum">
                  Creative %
                </label>
                <input
                  type="number"
                  value={weightCreative}
                  onChange={(e) => setWeightCreative(Number(e.target.value))}
                  className="editorial-input mt-1 w-full px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            <div className="mt-4">
              <label className="block font-mono text-[11px] uppercase text-vellum">
                n8n Home-Server Webhook URL (Google Tasks / WhatsApp / Telegram)
              </label>
              <input
                type="url"
                value={n8nUrl}
                onChange={(e) => setN8nUrl(e.target.value)}
                placeholder="https://n8n.yourdomain.com/webhook/nexus-daily-tasks"
                className="editorial-input mt-1 w-full px-3 py-2 font-mono text-xs"
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => savePreferencesAndPlan("generate")}
                className="btn-brass inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs uppercase"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Save &amp; Rebuild Schedule</span>
              </button>
              <button
                type="button"
                onClick={() => savePreferencesAndPlan("reschedule_missed")}
                className="btn-outline inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs uppercase"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>1-Click Reschedule Missed</span>
              </button>
              <button
                type="button"
                onClick={() => savePreferencesAndPlan("sync_n8n")}
                className="btn-outline inline-flex items-center gap-1.5 px-4 py-2 font-mono text-xs uppercase"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Push to n8n</span>
              </button>
              {schedStatus && (
                <span className="font-mono text-xs text-brass">{schedStatus}</span>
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
    <Suspense fallback={<div className="p-8 font-mono text-xs text-vellum">Loading Mentor Console...</div>}>
      <TasksWorkspace />
    </Suspense>
  );
}
