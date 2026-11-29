"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, ExternalLink, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DOMAIN_META } from "@/lib/utils";

type GlossaryItem = {
  term: string;
  indonesian_translation: string;
  definition: string;
};

type Material = {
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

export default function LearnPage() {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [selected, setSelected] = useState<Material | null>(null);
  const [selectedForSyllabus, setSelectedForSyllabus] = useState<string[]>([]);
  const [syllabusDomain, setSyllabusDomain] = useState("SOFTWARE_AI");
  const [targetLevel, setTargetLevel] = useState("INTERMEDIATE");
  const [focusTopic, setFocusTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genMessage, setGenMessage] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/materials")
      .then((r) => r.json())
      .then((data) => {
        const list: Material[] = data.materials ?? [];
        setMaterials(list);
        if (list.length > 0) setSelected(list[0]);
      });
  }, []);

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
    try {
      const res = await fetch("/api/syllabus/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          materialIds: selectedForSyllabus,
          domain: syllabusDomain,
          targetLevel,
          focusTopic,
          taskCount: 3,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate syllabus");
      setGenMessage(
        `Generated "${data.title}" with ${data.tasks_created?.length ?? 0} portfolio-grade tasks.`
      );
    } catch (err) {
      setGenMessage(err instanceof Error ? err.message : "Error generating syllabus");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-brass">
            Module 02 &amp; 03 / Knowledge Library &amp; AI Mentor
          </p>
          <h1 className="mt-1 font-serif text-4xl">
            Translated Library &amp; Project Syllabus Forge
          </h1>
        </div>
        <Link href="/ingest" className="btn-outline px-4 py-2 font-mono text-xs uppercase">
          + Ingest New Material
        </Link>
      </div>

      {/* AI Mentor Syllabus Generator Bar */}
      <form
        onSubmit={handleGenerateSyllabus}
        className="editorial-panel mt-6 grid gap-4 p-5 lg:grid-cols-12 lg:items-end"
      >
        <div className="lg:col-span-3">
          <label className="block font-mono text-[11px] uppercase text-vellum">
            Target Domain
          </label>
          <select
            value={syllabusDomain}
            onChange={(e) => setSyllabusDomain(e.target.value)}
            className="editorial-input mt-1 w-full px-3 py-2 text-sm"
          >
            <option value="SOFTWARE_AI">Software / AI Engineering</option>
            <option value="FOREIGN_LANG">Foreign Languages</option>
            <option value="CREATIVE_DIR">Creative Direction</option>
          </select>
        </div>

        <div className="lg:col-span-2">
          <label className="block font-mono text-[11px] uppercase text-vellum">
            Difficulty
          </label>
          <select
            value={targetLevel}
            onChange={(e) => setTargetLevel(e.target.value)}
            className="editorial-input mt-1 w-full px-3 py-2 text-sm"
          >
            <option value="FOUNDATION">Foundation</option>
            <option value="INTERMEDIATE">Intermediate</option>
            <option value="ADVANCED">Advanced</option>
            <option value="PRINCIPAL">Principal</option>
          </select>
        </div>

        <div className="lg:col-span-4">
          <label className="block font-mono text-[11px] uppercase text-vellum">
            Focus Topic ({selectedForSyllabus.length} sources checked)
          </label>
          <input
            type="text"
            value={focusTopic}
            onChange={(e) => setFocusTopic(e.target.value)}
            placeholder="e.g., Hybrid RAG Evaluation & Distributed Consensus"
            className="editorial-input mt-1 w-full px-3 py-2 text-sm"
          />
        </div>

        <div className="lg:col-span-3">
          <button
            type="submit"
            disabled={generating}
            className="btn-brass flex w-full items-center justify-center gap-2 px-4 py-2.5 font-mono text-xs uppercase tracking-wider"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{generating ? "Forging Tasks..." : "Generate Project Tasks"}</span>
          </button>
        </div>

        {genMessage && (
          <div className="lg:col-span-12 flex items-center justify-between border-t border-rule pt-3 font-mono text-xs text-verdigris">
            <span>{genMessage}</span>
            <Link href="/tasks" className="text-brass underline">
              Go to Tasks &amp; Grader →
            </Link>
          </div>
        )}
      </form>

      <div className="mt-8 grid gap-6 lg:grid-cols-12">
        {/* Left List */}
        <aside className="editorial-card p-4 lg:col-span-4">
          <p className="border-b border-rule pb-3 font-mono text-xs uppercase tracking-widest text-vellum">
            Ingested Materials ({materials.length})
          </p>
          <div className="mt-3 space-y-2">
            {materials.length === 0 ? (
              <p className="py-6 text-center text-sm text-vellum">
                No materials yet. Start at{" "}
                <Link href="/ingest" className="text-brass underline">
                  Ingest
                </Link>
                .
              </p>
            ) : (
              materials.map((mat) => {
                const dom = DOMAIN_META[mat.domain];
                const isSelected = selected?.id === mat.id;
                const checked = selectedForSyllabus.includes(mat.id);

                return (
                  <div
                    key={mat.id}
                    className={`border p-3 transition-colors ${
                      isSelected ? "border-brass bg-slateink" : "border-rule bg-obsidian"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 font-mono text-[10px] uppercase text-vellum">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSyllabusSource(mat.id)}
                          className="accent-[#c8a45d]"
                        />
                        <span>Use in Syllabus</span>
                      </label>
                      <span className={`border px-1.5 py-0.5 font-mono text-[10px] ${dom.accent}`}>
                        {mat.status}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelected(mat)}
                      className="mt-2 block w-full text-left font-serif text-lg leading-snug text-parchment hover:text-brass"
                    >
                      {mat.translatedTitle || mat.title}
                    </button>
                    <p className="mt-1 font-mono text-[10px] text-vellum">
                      {mat.sourceType} · {mat.chunkCount} chunks
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Editorial Reader */}
        <article className="editorial-card p-7 lg:col-span-8">
          {!selected ? (
            <div className="py-16 text-center text-vellum">
              <BookOpen className="mx-auto h-8 w-8 text-brass" />
              <p className="mt-3 font-serif text-xl">Select a knowledge artifact to read its Indonesian synthesis.</p>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
                <div>
                  <span className="font-mono text-[11px] uppercase tracking-widest text-brass">
                    Original: {selected.title}
                  </span>
                  <h2 className="mt-1 font-serif text-3xl text-parchment">
                    {selected.translatedTitle || selected.title}
                  </h2>
                </div>
                <div className="flex gap-2">
                  {selected.minioObjectKey && (
                    <button
                      onClick={() => openOriginalPdf(selected.id)}
                      className="btn-outline flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs uppercase"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Original MinIO PDF</span>
                    </button>
                  )}
                  {selected.sourceUrl && (
                    <a
                      href={selected.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-outline flex items-center gap-1.5 px-3 py-1.5 font-mono text-xs uppercase"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Source URL</span>
                    </a>
                  )}
                </div>
              </div>

              {selected.indonesianSummary && (
                <div className="mt-6 whitespace-pre-line text-sm leading-7 text-parchment/90">
                  {selected.indonesianSummary}
                </div>
              )}

              {selected.structuredNotes?.keyConcepts && (
                <section className="mt-8 border-t border-rule pt-6">
                  <h3 className="font-mono text-xs uppercase tracking-widest text-brass">
                    Key Concepts
                  </h3>
                  <ul className="mt-3 grid gap-2 md:grid-cols-2">
                    {selected.structuredNotes.keyConcepts.map((c, i) => (
                      <li key={i} className="border border-rule bg-obsidian p-3 text-sm text-parchment">
                        {c}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {selected.structuredNotes?.mentalModels && (
                <section className="mt-8 border-t border-rule pt-6">
                  <h3 className="font-mono text-xs uppercase tracking-widest text-verdigris">
                    Transferable Mental Models
                  </h3>
                  <ul className="mt-3 space-y-2">
                    {selected.structuredNotes.mentalModels.map((m, i) => (
                      <li key={i} className="border-l-2 border-verdigris pl-4 text-sm text-vellum">
                        {m}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {selected.structuredNotes?.glossary && (
                <section className="mt-8 border-t border-rule pt-6">
                  <h3 className="font-mono text-xs uppercase tracking-widest text-brass">
                    Bilingual Technical Glossary
                  </h3>
                  <div className="mt-3 divide-y divide-rule border border-rule bg-obsidian">
                    {selected.structuredNotes.glossary.map((g, i) => (
                      <div key={i} className="grid gap-2 p-3 sm:grid-cols-3">
                        <span className="font-mono text-xs text-brass">{g.term}</span>
                        <span className="font-mono text-xs text-parchment">
                          {g.indonesian_translation}
                        </span>
                        <span className="text-xs text-vellum">{g.definition}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {selected.structuredNotes?.practicalTakeaways && (
                <section className="mt-8 border-t border-rule pt-6">
                  <h3 className="font-mono text-xs uppercase tracking-widest text-brass">
                    Practical Takeaways
                  </h3>
                  <ul className="mt-3 space-y-1.5 text-sm text-vellum">
                    {selected.structuredNotes.practicalTakeaways.map((p, i) => (
                      <li key={i}>• {p}</li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </article>
      </div>
    </AppShell>
  );
}
