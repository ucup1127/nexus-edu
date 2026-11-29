"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Compass,
  ExternalLink,
  FolderGit2,
  Loader2,
  Sparkles,
} from "lucide-react";

type SuggestedResource = {
  title: string;
  url: string;
  resource_type: "DOCS" | "ARTICLE" | "GITHUB_REPO" | "PAPER";
  difficulty: "FOUNDATION" | "INTERMEDIATE" | "ADVANCED";
  why_recommended: string;
  can_auto_ingest: boolean;
};

type SuggestionResult = {
  topic_name: string;
  recommended_domain: "SOFTWARE_AI" | "FOREIGN_LANG" | "CREATIVE_DIR";
  topic_summary: string;
  learning_steps: string[];
  recommended_resources: SuggestedResource[];
  capstone_project_idea: string;
};

const QUICK_TOPICS = [
  "AdonisJS",
  "MongoDB",
  "Next.js + Prisma",
  "Python FastAPI",
  "AI Agent & RAG",
  "Go Backend",
  "Docker & CI/CD",
];

const TYPE_LABEL: Record<SuggestedResource["resource_type"], string> = {
  DOCS: "Dokumentasi Resmi",
  ARTICLE: "Artikel Teknis",
  GITHUB_REPO: "Repo GitHub",
  PAPER: "Paper Riset",
};

export function MaterialFinder({
  onMaterialIngested,
}: {
  onMaterialIngested?: () => void;
}) {
  const [topic, setTopic] = useState("");
  const [targetLevel, setTargetLevel] = useState("INTERMEDIATE");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SuggestionResult | null>(null);

  const [ingestingUrl, setIngestingUrl] = useState<string | null>(null);
  const [ingestedUrls, setIngestedUrls] = useState<Record<string, boolean>>({});
  const [creatingProject, setCreatingProject] = useState(false);
  const [projectCreatedMsg, setProjectCreatedMsg] = useState<string | null>(null);

  async function searchTopic(chosenTopic: string) {
    const clean = chosenTopic.trim();
    if (!clean) return;
    setTopic(clean);
    setLoading(true);
    setError(null);
    setProjectCreatedMsg(null);

    try {
      const res = await fetch("/api/materials/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: clean, targetLevel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mencari materi");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickIngest(resource: SuggestedResource) {
    if (!result) return;
    setIngestingUrl(resource.url);
    setError(null);

    try {
      const res = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: resource.title,
          domain: result.recommended_domain,
          sourceType: "URL",
          originalLanguage: "en",
          sourceUrl: resource.url,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal merangkum materi");
      setIngestedUrls((prev) => ({ ...prev, [resource.url]: true }));
      onMaterialIngested?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? `Gagal mengambil ${resource.title}: ${err.message}`
          : "Gagal merangkum sumber"
      );
    } finally {
      setIngestingUrl(null);
    }
  }

  async function handleCreateProjectFromTopic() {
    if (!result) return;
    setCreatingProject(true);
    setError(null);
    setProjectCreatedMsg(null);

    try {
      const res = await fetch("/api/syllabus/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materialIds: [],
          domain: result.recommended_domain,
          targetLevel,
          focusTopic: `${result.topic_name} — Output Proyek: ${result.capstone_project_idea}`,
          taskCount: 3,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat tugas proyek");
      setProjectCreatedMsg(
        `Silabus "${data.title}" (${data.tasks_created?.length ?? 0} tugas proyek) berhasil dibuat!`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat proyek");
    } finally {
      setCreatingProject(false);
    }
  }

  return (
    <section
      id="cari-materi"
      className="clean-card border-brand-tint bg-gradient-to-br from-[#FFFFFF] via-[#F9FBFF] to-[#EFF6FF] p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
            <Compass className="h-3.5 w-3.5" />
            <span>Pencari &amp; Saran Materi Teknologi AI</span>
          </span>
          <h2 className="mt-2.5 font-display text-xl font-extrabold text-ink sm:text-2xl">
            Mau Belajar Teknologi Apa Hari Ini?
          </h2>
          <p className="mt-1 text-sm text-muted">
            Ketik framework, bahasa pemrograman, database, atau topik AI apa saja. AI akan mencarikan referensi terpercaya, menyusun alur belajar, dan menyiapkan proyek portofolio akhirnya.
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          searchTopic(topic);
        }}
        className="mt-5 flex flex-col gap-3 sm:flex-row"
      >
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Misal: AdonisJS, MongoDB aggregation, Golang gRPC, LLM Agents..."
          className="clean-input flex-1 px-4 py-3 text-sm"
        />
        <select
          value={targetLevel}
          onChange={(e) => setTargetLevel(e.target.value)}
          className="clean-input px-3.5 py-3 text-sm sm:w-44"
        >
          <option value="FOUNDATION">Level: Dasar</option>
          <option value="INTERMEDIATE">Level: Menengah</option>
          <option value="ADVANCED">Level: Mahir</option>
        </select>
        <button
          type="submit"
          disabled={loading || topic.trim().length < 2}
          className="btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 text-sm"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          <span>{loading ? "Mencari Materi..." : "Carikan Materi"}</span>
        </button>
      </form>

      {/* Quick Chips */}
      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted">Coba cepat:</span>
        {QUICK_TOPICS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => searchTopic(chip)}
            className="rounded-full border border-subtle bg-surface px-3 py-1 text-xs font-semibold text-ink transition hover:border-brand hover:text-brand"
          >
            {chip}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-6 space-y-5 border-t border-subtle pt-6">
          <div className="rounded-2xl bg-surface p-5 shadow-sm border border-subtle">
            <h3 className="font-display text-lg font-bold text-ink">
              Ringkasan Topik: {result.topic_name}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              {result.topic_summary}
            </p>

            <div className="mt-4">
              <p className="text-xs font-bold uppercase tracking-wider text-brand">
                Alur Belajar Menuju Proyek
              </p>
              <ol className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {result.learning_steps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl bg-surfaceSoft p-3 text-xs font-medium text-ink"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div>
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-muted">
              Sumber Materi yang Disarankan ({result.recommended_resources.length})
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              {result.recommended_resources.map((resItem, idx) => {
                const isIngesting = ingestingUrl === resItem.url;
                const isDone = ingestedUrls[resItem.url];

                return (
                  <div
                    key={idx}
                    className="flex flex-col justify-between rounded-2xl border border-subtle bg-surface p-4 shadow-sm"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[10px] font-bold text-brand">
                          {TYPE_LABEL[resItem.resource_type]}
                        </span>
                        <span className="text-[11px] font-medium text-muted">
                          {resItem.difficulty}
                        </span>
                      </div>
                      <h4 className="mt-2 font-display text-sm font-bold text-ink">
                        {resItem.title}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {resItem.why_recommended}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-subtle pt-3">
                      <a
                        href={resItem.url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-[11px]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Buka Sumber</span>
                      </a>

                      {isDone ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-pastel-mintBg px-3 py-1.5 text-[11px] font-bold text-pastel-mintText">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Tersimpan di Perpustakaan
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isIngesting}
                          onClick={() => handleQuickIngest(resItem)}
                          className="btn-primary inline-flex items-center gap-1 px-3 py-1.5 text-[11px]"
                        >
                          {isIngesting ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <BookMarked className="h-3 w-3" />
                          )}
                          <span>
                            {isIngesting ? "Merangkum..." : "Rangkum ke Perpustakaan"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Target Output: Proyek Portofolio */}
          <div className="rounded-2xl border border-brand-tint bg-gradient-to-r from-[#E6F1FF] to-[#F3F8FF] p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-brand shadow-sm">
                  <FolderGit2 className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-brand">
                    Output Akhir: Proyek Portofolio
                  </p>
                  <p className="mt-1 text-sm font-semibold text-ink">
                    {result.capstone_project_idea}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={creatingProject}
                onClick={handleCreateProjectFromTopic}
                className="btn-primary inline-flex shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-xs"
              >
                {creatingProject ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5" />
                )}
                <span>
                  {creatingProject
                    ? "Membuat Tugas..."
                    : "Buatkan Tugas Proyek Ini"}
                </span>
              </button>
            </div>

            {projectCreatedMsg && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-pastel-mintText">
                <span>{projectCreatedMsg}</span>
                <Link href="/tasks" className="text-brand underline">
                  Kerjakan di Proyek &amp; Tugas →
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
