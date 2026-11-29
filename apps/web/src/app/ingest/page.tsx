"use client";

import { useState } from "react";
import Link from "next/link";
import { FileUp, Globe, Search, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";

type SearchMatch = {
  id: string;
  material_id: string;
  title: string;
  translated_title: string | null;
  domain: string;
  chunk_index: number;
  content: string;
  similarity: number;
};

export default function IngestPage() {
  const [mode, setMode] = useState<"FILE" | "URL">("FILE");
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState("SOFTWARE_AI");
  const [sourceType, setSourceType] = useState("PDF");
  const [originalLanguage, setOriginalLanguage] = useState("en");
  const [sourceUrl, setSourceUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<SearchMatch[]>([]);

  async function handleIngest(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setResultMsg(null);
    setErrorMsg(null);

    try {
      let res: Response;
      if (mode === "FILE") {
        if (!file) throw new Error("Select a PDF, e-book, or Markdown file first.");
        const form = new FormData();
        form.append("file", file);
        form.append("title", title || file.name);
        form.append("domain", domain);
        form.append("sourceType", sourceType);
        form.append("originalLanguage", originalLanguage);
        res = await fetch("/api/materials", { method: "POST", body: form });
      } else {
        if (!sourceUrl.trim()) throw new Error("Enter an article or paper URL.");
        res = await fetch("/api/materials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title || sourceUrl,
            domain,
            sourceType: "URL",
            originalLanguage,
            sourceUrl,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ingestion failed");

      setResultMsg(
        `Ingested "${data.ingestResult?.translated_title ?? title}" (${data.ingestResult?.chunk_count ?? 0} pgvector chunks indexed).`
      );
      setTitle("");
      setSourceUrl("");
      setFile(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error during ingestion");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      const res = await fetch("/api/materials/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, topK: 6 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Search failed");
      setMatches(data.results || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  return (
    <AppShell>
      <div className="border-b border-rule pb-6">
        <p className="font-mono text-xs uppercase tracking-widest text-brass">
          Module 02 / MinIO + Gemini Indonesian Translator
        </p>
        <h1 className="mt-1 font-serif text-4xl">Knowledge Ingestion Pipeline</h1>
        <p className="mt-2 max-w-2xl text-sm text-vellum">
          Upload international PDFs, e-books, or arXiv/web articles to your home-server MinIO vault. The FastAPI worker extracts text, generates 768-dim <code className="font-mono text-xs text-brass">pgvector</code> embeddings, and synthesizes natural technical Indonesian notes.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <form onSubmit={handleIngest} className="editorial-card space-y-5 p-6 lg:col-span-6">
          <div className="flex gap-2 border-b border-rule pb-4">
            <button
              type="button"
              onClick={() => setMode("FILE")}
              className={`flex items-center gap-2 border px-3.5 py-2 font-mono text-xs uppercase ${
                mode === "FILE" ? "border-brass bg-brass/15 text-brass" : "border-rule text-vellum"
              }`}
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Upload to MinIO</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("URL")}
              className={`flex items-center gap-2 border px-3.5 py-2 font-mono text-xs uppercase ${
                mode === "URL" ? "border-brass bg-brass/15 text-brass" : "border-rule text-vellum"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Scrape Article / Paper URL</span>
            </button>
          </div>

          <div>
            <label className="block font-mono text-xs uppercase tracking-wider text-vellum">
              Title / Reference Label
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Designing Data-Intensive Applications Ch.7"
              className="editorial-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block font-mono text-xs uppercase tracking-wider text-vellum">
                Domain
              </label>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="editorial-input mt-1.5 w-full px-3 py-2.5 text-sm"
              >
                <option value="SOFTWARE_AI">Software / AI</option>
                <option value="FOREIGN_LANG">Foreign Language</option>
                <option value="CREATIVE_DIR">Creative Direction</option>
              </select>
            </div>

            <div>
              <label className="block font-mono text-xs uppercase tracking-wider text-vellum">
                Source Format
              </label>
              <select
                value={mode === "URL" ? "URL" : sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                disabled={mode === "URL"}
                className="editorial-input mt-1.5 w-full px-3 py-2.5 text-sm"
              >
                <option value="PDF">PDF</option>
                <option value="EBOOK">E-Book</option>
                <option value="PAPER">Research Paper</option>
                <option value="MARKDOWN">Markdown</option>
              </select>
            </div>

            <div>
              <label className="block font-mono text-xs uppercase tracking-wider text-vellum">
                Source Lang
              </label>
              <input
                type="text"
                value={originalLanguage}
                onChange={(e) => setOriginalLanguage(e.target.value)}
                placeholder="en / ja / de"
                className="editorial-input mt-1.5 w-full px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          {mode === "FILE" ? (
            <div>
              <label className="block font-mono text-xs uppercase tracking-wider text-vellum">
                Document File (PDF / Text / Markdown)
              </label>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="editorial-input mt-1.5 w-full px-3 py-2 text-sm file:mr-4 file:border-0 file:bg-brass file:px-3 file:py-1 file:font-mono file:text-xs file:text-obsidian"
              />
            </div>
          ) : (
            <div>
              <label className="block font-mono text-xs uppercase tracking-wider text-vellum">
                Source URL
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://arxiv.org/pdf/... or https://..."
                className="editorial-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          )}

          {errorMsg && (
            <div className="border border-crimson/60 bg-crimson/10 p-3 font-mono text-xs text-crimson">
              {errorMsg}
            </div>
          )}

          {resultMsg && (
            <div className="border border-verdigris/60 bg-verdigris/10 p-3 text-xs text-parchment">
              <p className="font-mono text-verdigris">{resultMsg}</p>
              <Link href="/learn" className="mt-2 inline-block font-mono text-brass underline">
                Inspect Indonesian Synthesis &amp; Generate Syllabus →
              </Link>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-brass flex w-full items-center justify-center gap-2 px-5 py-3 font-mono text-xs uppercase tracking-widest"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {submitting ? "Extracting, Translating & Embedding..." : "Ingest & Translate to Indonesian"}
            </span>
          </button>
        </form>

        {/* Semantic Vector Search */}
        <section className="editorial-card p-6 lg:col-span-6">
          <div className="border-b border-rule pb-4">
            <h2 className="font-serif text-2xl">Semantic Knowledge Recall (pgvector)</h2>
            <p className="mt-1 text-xs text-vellum">
              Query embedded chunks across all ingested books, papers, and articles.
            </p>
          </div>

          <form onSubmit={handleSearch} className="mt-4 flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search mental models, algorithms, narrative techniques..."
              className="editorial-input flex-1 px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={searching}
              className="btn-outline flex items-center gap-1.5 px-4 py-2 font-mono text-xs uppercase"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{searching ? "..." : "Query"}</span>
            </button>
          </form>

          <div className="mt-5 space-y-3">
            {matches.length === 0 ? (
              <p className="py-8 text-center font-mono text-xs text-vellum">
                Enter a semantic query to retrieve relevant passages from PostgreSQL pgvector.
              </p>
            ) : (
              matches.map((m) => (
                <div key={m.id} className="border border-rule bg-obsidian p-4">
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase text-brass">
                    <span>{m.translated_title || m.title}</span>
                    <span>SIM {(m.similarity * 100).toFixed(1)}%</span>
                  </div>
                  <p className="mt-2 line-clamp-5 text-xs leading-relaxed text-vellum">
                    {m.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
