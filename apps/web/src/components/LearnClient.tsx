"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, Search, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CoursePlayer, type CourseSyllabus } from "@/components/CoursePlayer";

const QUICK_TOPICS = [
  "Cyber Security",
  "Python Automation",
  "OSINT & Web Recon",
  "REST API Backend",
  "AI Agent & RAG",
  "Docker & DevSecOps",
];

export function LearnClient({
  initialSyllabi,
  ownerEmail,
  ownerName,
  verifiedCount = 0,
}: {
  initialSyllabi: CourseSyllabus[];
  ownerEmail?: string | null;
  ownerName?: string | null;
  verifiedCount?: number;
}) {
  const params = useSearchParams();
  const initialTopic = params.get("topic") ?? "";

  const [syllabi, setSyllabi] = useState<CourseSyllabus[]>(initialSyllabi);
  const [selectedSyllabusId, setSelectedSyllabusId] = useState<string | null>(
    initialSyllabi[0]?.id ?? null
  );

  const [focusTopic, setFocusTopic] = useState(initialTopic);
  const [domain, setDomain] = useState("SOFTWARE_AI");
  const [targetLevel, setTargetLevel] = useState("INTERMEDIATE");
  const [sessionCount, setSessionCount] = useState(4);

  const [generating, setGenerating] = useState(false);
  const [genMessage, setGenMessage] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTopic) {
      setFocusTopic(initialTopic);
    }
  }, [initialTopic]);

  async function refreshSyllabi(selectId?: string) {
    const res = await fetch("/api/syllabus");
    const data = await res.json();
    const list: CourseSyllabus[] = data.syllabi ?? [];
    setSyllabi(list);
    if (selectId) {
      setSelectedSyllabusId(selectId);
    } else if (list.length > 0 && !selectedSyllabusId) {
      setSelectedSyllabusId(list[0].id);
    }
  }

  async function generateCourse(chosenTopic?: string) {
    const topicToUse = (chosenTopic ?? focusTopic).trim();
    if (topicToUse.length < 2) {
      setGenError("Ketik topik yang ingin kamu pelajari (minimal 2 karakter).");
      return;
    }

    setFocusTopic(topicToUse);
    setGenerating(true);
    setGenMessage(null);
    setGenError(null);

    try {
      const res = await fetch("/api/syllabus/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materialIds: [],
          domain,
          targetLevel,
          focusTopic: topicToUse,
          sessionCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyusun kursus");

      setGenMessage(
        `Kursus "${data.title}" (${data.sessions_count ?? sessionCount} sesi + kuis + proyek tools) siap dipelajari!`
      );
      await refreshSyllabi(data.syllabus_id);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Gagal menyusun kursus");
    } finally {
      setGenerating(false);
    }
  }

  function handleSyllabusUpdated(updated: CourseSyllabus) {
    setSyllabi((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
  }

  return (
    <AppShell
      ownerEmail={ownerEmail}
      ownerName={ownerName}
      verifiedCount={verifiedCount}
    >
      {/* Hero Pencarian Topik Utama */}
      <section className="rounded-3xl border border-brand-tint bg-gradient-to-br from-[#EAF3FF] via-[#F4F8FF] to-[#E2EEFF] p-5 sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-brand shadow-sm sm:text-xs">
          <Sparkles className="h-3.5 w-3.5" />
          <span>Cari Topik → Materi Sesi → Kuis → Tools GitHub</span>
        </span>

        <h1 className="mt-3 font-display text-2xl font-extrabold text-ink sm:text-3xl">
          Mau Belajar &amp; Bikin Tools Apa Hari Ini?
        </h1>
        <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted sm:text-sm">
          Ketik topik apa saja. Web akan mencarikan materinya dari internet, menyusunnya per sesi, membuat soal pilihan ganda tiap akhir sesi, dan memberi proyek pembuatan tools nyata untuk GitHub &amp; portofolio kamu.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            generateCourse();
          }}
          className="mt-5 space-y-3"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={focusTopic}
                onChange={(e) => setFocusTopic(e.target.value)}
                placeholder="Misal: Cyber Security, OSINT Tool, Python Automation, API..."
                className="clean-input w-full bg-white py-3 pl-10 pr-4 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={generating || focusTopic.trim().length < 2}
              className="btn-primary inline-flex items-center justify-center gap-2 px-6 py-3 text-sm"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Mencari &amp; Menyusun...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  <span>Carikan Materi &amp; Buat Kursus</span>
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <select
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="clean-input bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="SOFTWARE_AI">Bidang: AI, Keamanan &amp; Sistem</option>
              <option value="FOREIGN_LANG">Bidang: Bahasa Pemrograman</option>
              <option value="CREATIVE_DIR">Bidang: Web, Framework &amp; Tools</option>
            </select>

            <select
              value={targetLevel}
              onChange={(e) => setTargetLevel(e.target.value)}
              className="clean-input bg-white px-3 py-2 text-xs font-medium"
            >
              <option value="FOUNDATION">Level: Dasar (Pemula)</option>
              <option value="INTERMEDIATE">Level: Menengah</option>
              <option value="ADVANCED">Level: Mahir</option>
            </select>

            <select
              value={sessionCount}
              onChange={(e) => setSessionCount(Number(e.target.value))}
              className="clean-input bg-white px-3 py-2 text-xs font-medium"
            >
              <option value={3}>3 Sesi + Proyek Tools</option>
              <option value={4}>4 Sesi + Proyek Tools</option>
              <option value={5}>5 Sesi + Proyek Tools</option>
            </select>
          </div>
        </form>

        {/* Topik Populer */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-muted">Coba cepat:</span>
          {QUICK_TOPICS.map((t) => (
            <button
              key={t}
              type="button"
              disabled={generating}
              onClick={() => generateCourse(t)}
              className="rounded-full border border-subtle bg-white px-3 py-1 text-xs font-medium text-ink transition hover:border-brand hover:text-brand"
            >
              {t}
            </button>
          ))}
        </div>

        {genError && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
            {genError}
          </div>
        )}

        {genMessage && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-pastel-mintBg p-3.5 text-xs font-semibold text-pastel-mintText">
            <span>{genMessage}</span>
            <Link href="/tasks" className="font-bold text-brand underline">
              Buka Proyek &amp; Cek GitHub →
            </Link>
          </div>
        )}
      </section>

      {/* Kursus Tutorial Bertahap + Kuis Pilihan Ganda */}
      <div className="mt-6">
        <CoursePlayer
          syllabi={syllabi}
          selectedSyllabusId={selectedSyllabusId}
          onSelectSyllabus={setSelectedSyllabusId}
          onSyllabusUpdated={handleSyllabusUpdated}
        />
      </div>
    </AppShell>
  );
}
