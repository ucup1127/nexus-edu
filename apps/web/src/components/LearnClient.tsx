"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  BookOpen,
  Compass,
  ExternalLink,
  GraduationCap,
  Library,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CatalogBrowser } from "@/components/CatalogBrowser";
import {
  CoursePlayer,
  MarkdownTutorial,
  type CourseSyllabus,
} from "@/components/CoursePlayer";
import { MaterialFinder } from "@/components/MaterialFinder";
import { DOMAIN_META, MATERIAL_STATUS_ID } from "@/lib/utils";

type GlossaryItem = {
  term: string;
  indonesian_translation: string;
  definition: string;
};

export type LearnMaterial = {
  id: string;
  title: string;
  translatedTitle: string | null;
  domain: keyof typeof DOMAIN_META;
  sourceType: string;
  status: string;
  minioObjectKey: string | null;
  sourceUrl: string | null;
  indonesianSummary: string | null;
  chunkCount: number;
  structuredNotes: {
    keyConcepts?: string[];
    mentalModels?: string[];
    glossary?: GlossaryItem[];
    practicalTakeaways?: string[];
  } | null;
};

export function LearnClient({
  initialMaterials,
  initialSyllabi,
  ownerEmail,
  ownerName,
}: {
  initialMaterials: LearnMaterial[];
  initialSyllabi: CourseSyllabus[];
  ownerEmail?: string | null;
  ownerName?: string | null;
}) {
  const params = useSearchParams();
  const initialTopic = params.get("topic") ?? "";

  const [discoveryTab, setDiscoveryTab] = useState<"AI_FINDER" | "CATALOG">(
    "AI_FINDER"
  );
  const [workspaceTab, setWorkspaceTab] = useState<"COURSES" | "MATERIALS">(
    "COURSES"
  );

  const [materials, setMaterials] = useState<LearnMaterial[]>(initialMaterials);
  const [selected, setSelected] = useState<LearnMaterial | null>(
    initialMaterials[0] ?? null
  );
  const [selectedForSyllabus, setSelectedForSyllabus] = useState<string[]>([]);

  const [syllabi, setSyllabi] = useState<CourseSyllabus[]>(initialSyllabi);
  const [selectedSyllabusId, setSelectedSyllabusId] = useState<string | null>(
    initialSyllabi[0]?.id ?? null
  );

  const [syllabusDomain, setSyllabusDomain] = useState("SOFTWARE_AI");
  const [targetLevel, setTargetLevel] = useState("INTERMEDIATE");
  const [sessionCount, setSessionCount] = useState(4);
  const [focusTopic, setFocusTopic] = useState(initialTopic);
  const [generating, setGenerating] = useState(false);
  const [genMessage, setGenMessage] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTopic) {
      setFocusTopic(initialTopic);
    }
  }, [initialTopic]);

  function refreshMaterials() {
    fetch("/api/materials")
      .then((r) => r.json())
      .then((data) => {
        const list: LearnMaterial[] = data.materials ?? [];
        setMaterials(list);
        if (list.length > 0 && !selected) setSelected(list[0]);
      });
  }

  function refreshSyllabi(selectId?: string) {
    fetch("/api/syllabus")
      .then((r) => r.json())
      .then((data) => {
        const list: CourseSyllabus[] = data.syllabi ?? [];
        setSyllabi(list);
        if (selectId) {
          setSelectedSyllabusId(selectId);
        } else if (list.length > 0 && !selectedSyllabusId) {
          setSelectedSyllabusId(list[0].id);
        }
      });
  }

  async function openOriginalPdf(id: string) {
    const res = await fetch(`/api/materials/${id}/presign`);
    const data = await res.json();
    if (data.url) window.open(data.url, "_blank", "noopener,noreferrer");
  }

  function toggleSyllabusSource(id: string) {
    setSelectedForSyllabus((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleGenerateSyllabus(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setGenMessage(null);
    setGenError(null);
    try {
      const res = await fetch("/api/syllabus/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materialIds: selectedForSyllabus,
          domain: syllabusDomain,
          targetLevel,
          focusTopic,
          sessionCount,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal membuat kursus");
      setGenMessage(
        `Berhasil membuat kursus "${data.title}" (${data.sessions_count ?? sessionCount} sesi tutorial + kuis pilihan ganda & 1 Proyek Akhir).`
      );
      refreshSyllabi(data.syllabus_id);
      setWorkspaceTab("COURSES");
    } catch (err) {
      setGenError(err instanceof Error ? err.message : "Gagal membuat kursus");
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
    <AppShell ownerEmail={ownerEmail} ownerName={ownerName}>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-brand-tint bg-gradient-to-r from-[#EAF3FF] to-[#F6FAFF] p-6 sm:p-8">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand shadow-sm">
            Kursus Tutorial Bertahap, Kuis Sesi &amp; Perpustakaan Pengetahuan
          </span>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-ink sm:text-3xl">
            Belajar Terstruktur, Kuis &amp; Proyek Akhir
          </h1>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            Pelajari materi tutorial lengkap yang dibagi ke beberapa sesi, uji pemahaman dengan kuis pilihan ganda tiap akhir sesi, lalu selesaikan proyek akhirnya.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDiscoveryTab("CATALOG")}
            className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2.5 text-xs"
          >
            <Library className="h-3.5 w-3.5 text-brand" />
            <span>Katalog E-Book Gratis</span>
          </button>
          <Link href="/ingest" className="btn-primary px-5 py-2.5 text-xs">
            + Unggah Materi Baru
          </Link>
        </div>
      </div>

      {/* Switcher Saran AI & Katalog Free Programming Books */}
      <div className="mt-6 space-y-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDiscoveryTab("AI_FINDER")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              discoveryTab === "AI_FINDER"
                ? "bg-brand text-white shadow-sm"
                : "bg-white text-muted ring-1 ring-subtle hover:text-ink"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>Saran Materi AI</span>
          </button>
          <button
            type="button"
            onClick={() => setDiscoveryTab("CATALOG")}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
              discoveryTab === "CATALOG"
                ? "bg-brand text-white shadow-sm"
                : "bg-white text-muted ring-1 ring-subtle hover:text-ink"
            }`}
          >
            <Library className="h-3.5 w-3.5" />
            <span>Katalog E-Book &amp; Kursus (Indonesia)</span>
          </button>
        </div>

        {discoveryTab === "AI_FINDER" ? (
          <MaterialFinder onMaterialIngested={refreshMaterials} />
        ) : (
          <CatalogBrowser onMaterialIngested={refreshMaterials} />
        )}
      </div>

      {/* Generator Kursus Tutorial Bertahap */}
      <form
        onSubmit={handleGenerateSyllabus}
        className="clean-card mt-6 grid gap-4 p-5 lg:grid-cols-12 lg:items-end"
      >
        <div className="lg:col-span-12">
          <h2 className="font-display text-base font-extrabold text-ink">
            Buat Kursus Tutorial Bertahap (Materi Sesi + Kuis + Proyek Akhir)
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Tulis topik apa saja atau centang materi dari tab &ldquo;Rangkuman Materi Tersimpan&rdquo; ({selectedForSyllabus.length} dipilih).
          </p>
        </div>

        <div className="lg:col-span-3">
          <label className="block text-xs font-semibold text-ink">
            Bidang Target
          </label>
          <select
            value={syllabusDomain}
            onChange={(e) => setSyllabusDomain(e.target.value)}
            className="clean-input mt-1.5 w-full px-3 py-2.5 text-sm"
          >
            <option value="SOFTWARE_AI">AI, Data &amp; Arsitektur Sistem</option>
            <option value="FOREIGN_LANG">Bahasa Pemrograman</option>
            <option value="CREATIVE_DIR">Framework &amp; Database</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-ink">
            Tingkat Kesulitan
          </label>
          <select
            value={targetLevel}
            onChange={(e) => setTargetLevel(e.target.value)}
            className="clean-input mt-1.5 w-full px-3 py-2.5 text-sm"
          >
            <option value="FOUNDATION">Dasar</option>
            <option value="INTERMEDIATE">Menengah</option>
            <option value="ADVANCED">Mahir</option>
            <option value="PRINCIPAL">Utama / Arsitek</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="block text-xs font-semibold text-ink">
            Jumlah Sesi
          </label>
          <select
            value={sessionCount}
            onChange={(e) => setSessionCount(Number(e.target.value))}
            className="clean-input mt-1.5 w-full px-3 py-2.5 text-sm"
          >
            <option value={3}>3 Sesi + Proyek</option>
            <option value={4}>4 Sesi + Proyek</option>
            <option value={5}>5 Sesi + Proyek</option>
          </select>
        </div>

        <div className="lg:col-span-3">
          <label className="block text-xs font-semibold text-ink">
            Topik Kursus
          </label>
          <input
            type="text"
            value={focusTopic}
            onChange={(e) => setFocusTopic(e.target.value)}
            placeholder="Misal: Python Dasar, RAG, Docker, Product Analytics..."
            className="clean-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="lg:col-span-2">
          <button
            type="submit"
            disabled={generating}
            className="btn-primary flex w-full items-center justify-center gap-2 py-2.5 text-xs"
          >
            <Sparkles className="h-4 w-4" />
            <span>{generating ? "Menyusun..." : "Buat Kursus"}</span>
          </button>
        </div>

        {genError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700 lg:col-span-12">
            {genError}
          </div>
        )}

        {genMessage && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-pastel-mintBg p-3.5 text-xs font-medium text-pastel-mintText lg:col-span-12">
            <span>{genMessage}</span>
            <Link href="/tasks" className="font-bold text-brand underline">
              Lihat Proyek Akhir di /tasks →
            </Link>
          </div>
        )}
      </form>

      {/* Switcher Kursus Tutorial vs Perpustakaan Materi */}
      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setWorkspaceTab("COURSES")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
            workspaceTab === "COURSES"
              ? "bg-brand text-white shadow-sm"
              : "bg-white text-muted ring-1 ring-subtle hover:text-ink"
          }`}
        >
          <GraduationCap className="h-3.5 w-3.5" />
          <span>Kursus Tutorial &amp; Kuis ({syllabi.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setWorkspaceTab("MATERIALS")}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
            workspaceTab === "MATERIALS"
              ? "bg-brand text-white shadow-sm"
              : "bg-white text-muted ring-1 ring-subtle hover:text-ink"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Rangkuman Materi Tersimpan ({materials.length})</span>
        </button>
      </div>

      <div className="mt-4">
        {workspaceTab === "COURSES" ? (
          <CoursePlayer
            syllabi={syllabi}
            selectedSyllabusId={selectedSyllabusId}
            onSelectSyllabus={setSelectedSyllabusId}
            onSyllabusUpdated={handleSyllabusUpdated}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Daftar Materi Kiri */}
            <aside className="clean-card p-4 lg:col-span-4">
              <p className="border-b border-subtle pb-3 text-xs font-bold uppercase tracking-wider text-muted">
                Daftar Materi ({materials.length})
              </p>
              <div className="mt-3 space-y-2.5">
                {materials.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted">
                    Belum ada materi. Mulai dari{" "}
                    <Link href="/ingest" className="font-semibold text-brand underline">
                      Unggah Materi
                    </Link>{" "}
                    atau pilih dari Katalog E-Book di atas.
                  </p>
                ) : (
                  materials.map((mat) => {
                    const dom = DOMAIN_META[mat.domain];
                    const isSelected = selected?.id === mat.id;
                    const checked = selectedForSyllabus.includes(mat.id);

                    return (
                      <div
                        key={mat.id}
                        className={`rounded-2xl border p-3.5 transition-all ${
                          isSelected
                            ? "border-brand bg-brand-soft/60"
                            : "border-subtle bg-surfaceSoft hover:border-brand/30"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[11px] font-medium text-muted">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSyllabusSource(mat.id)}
                              className="h-3.5 w-3.5 rounded accent-brand"
                            />
                            <span>Pakai di Kursus</span>
                          </label>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${dom.badge}`}
                          >
                            {MATERIAL_STATUS_ID[mat.status] ?? mat.status}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelected(mat)}
                          className="mt-2 block w-full text-left font-display text-sm font-bold text-ink hover:text-brand"
                        >
                          {mat.translatedTitle || mat.title}
                        </button>
                        <p className="mt-1 text-[11px] text-muted">
                          {mat.sourceType} • {mat.chunkCount} potongan vektor
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Pembaca Rangkuman Kanan */}
            <article className="clean-card p-6 sm:p-8 lg:col-span-8">
              {!selected ? (
                <div className="py-16 text-center text-muted">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                    <BookOpen className="h-7 w-7" />
                  </div>
                  <p className="mt-4 font-display text-lg font-bold text-ink">
                    Pilih Materi untuk Membaca Sintesis Indonesia
                  </p>
                </div>
              ) : (
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-subtle pb-5">
                    <div>
                      <span className="text-xs font-semibold text-brand">
                        Judul Asli: {selected.title}
                      </span>
                      <h2 className="mt-1 font-display text-2xl font-extrabold text-ink sm:text-3xl">
                        {selected.translatedTitle || selected.title}
                      </h2>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selected.minioObjectKey && (
                        <button
                          onClick={() => openOriginalPdf(selected.id)}
                          className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Buka PDF Asli (MinIO)</span>
                        </button>
                      )}
                      {selected.sourceUrl && (
                        <a
                          href={selected.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Tautan Sumber</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {selected.indonesianSummary && (
                    <div className="mt-6">
                      <MarkdownTutorial content={selected.indonesianSummary} />
                    </div>
                  )}

                  {selected.structuredNotes?.keyConcepts && (
                    <section className="mt-8 border-t border-subtle pt-6">
                      <h3 className="font-display text-sm font-bold uppercase tracking-wider text-brand">
                        Konsep Kunci
                      </h3>
                      <ul className="mt-3 grid gap-2.5 md:grid-cols-2">
                        {selected.structuredNotes.keyConcepts.map((c, i) => (
                          <li
                            key={i}
                            className="rounded-2xl bg-surfaceSoft p-3.5 text-sm font-medium text-ink"
                          >
                            {c}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {selected.structuredNotes?.mentalModels && (
                    <section className="mt-8 border-t border-subtle pt-6">
                      <h3 className="font-display text-sm font-bold uppercase tracking-wider text-pastel-mintText">
                        Model Mental &amp; Prinsip Utama
                      </h3>
                      <ul className="mt-3 space-y-2.5">
                        {selected.structuredNotes.mentalModels.map((m, i) => (
                          <li
                            key={i}
                            className="rounded-2xl border-l-4 border-pastel-mintText bg-pastel-mintBg/40 px-4 py-3 text-sm text-ink"
                          >
                            {m}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {selected.structuredNotes?.glossary && (
                    <section className="mt-8 border-t border-subtle pt-6">
                      <h3 className="font-display text-sm font-bold uppercase tracking-wider text-brand">
                        Glosarium Istilah Teknis
                      </h3>
                      <div className="mt-3 divide-y divide-subtle overflow-hidden rounded-2xl border border-subtle bg-surfaceSoft">
                        {selected.structuredNotes.glossary.map((g, i) => (
                          <div key={i} className="grid gap-2 p-3.5 sm:grid-cols-3">
                            <span className="font-mono text-xs font-semibold text-brand">
                              {g.term}
                            </span>
                            <span className="text-xs font-bold text-ink">
                              {g.indonesian_translation}
                            </span>
                            <span className="text-xs text-muted">{g.definition}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {selected.structuredNotes?.practicalTakeaways && (
                    <section className="mt-8 border-t border-subtle pt-6">
                      <h3 className="font-display text-sm font-bold uppercase tracking-wider text-ink">
                        Langkah Praktis yang Bisa Langsung Diterapkan
                      </h3>
                      <ul className="mt-3 space-y-2 text-sm text-muted">
                        {selected.structuredNotes.practicalTakeaways.map((p, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                            <span>{p}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </div>
              )}
            </article>
          </div>
        )}
      </div>
    </AppShell>
  );
}
