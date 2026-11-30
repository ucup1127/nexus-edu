"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { FileUp, Globe, Library, Search, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CatalogBrowser, type CatalogItem } from "@/components/CatalogBrowser";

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

function IngestContent() {
  const params = useSearchParams();
  const initialQuery = params.get("q") ?? "";

  const [mode, setMode] = useState<"FILE" | "URL">("FILE");
  const [showCatalog, setShowCatalog] = useState(false);
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState("SOFTWARE_AI");
  const [sourceType, setSourceType] = useState("PDF");
  const [originalLanguage, setOriginalLanguage] = useState("en");
  const [sourceUrl, setSourceUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [query, setQuery] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState<SearchMatch[]>([]);

  async function executeSearch(q: string) {
    if (!q.trim()) return;
    setSearching(true);
    try {
      const res = await fetch("/api/materials/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q, topK: 6 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Pencarian gagal");
      setMatches(data.results || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Pencarian gagal");
    } finally {
      setSearching(false);
    }
  }

  useEffect(() => {
    if (initialQuery) {
      executeSearch(initialQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  async function handleIngest(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setResultMsg(null);
    setErrorMsg(null);

    try {
      let res: Response;
      if (mode === "FILE") {
        if (!file) throw new Error("Pilih file PDF, e-book, atau Markdown terlebih dahulu.");
        const form = new FormData();
        form.append("file", file);
        form.append("title", title || file.name);
        form.append("domain", domain);
        form.append("sourceType", sourceType);
        form.append("originalLanguage", originalLanguage);
        res = await fetch("/api/materials", { method: "POST", body: form });
      } else {
        if (!sourceUrl.trim()) throw new Error("Masukkan tautan URL artikel atau jurnal.");
        res = await fetch("/api/materials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title || sourceUrl,
            domain,
            sourceType: sourceType === "EBOOK" ? "EBOOK" : "URL",
            originalLanguage,
            sourceUrl,
          }),
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Proses unggah gagal");

      setResultMsg(
        `Berhasil memproses "${data.ingestResult?.translated_title ?? title}" (${data.ingestResult?.chunk_count ?? 0} potongan terindeks ke pgvector).`
      );
      setTitle("");
      setSourceUrl("");
      setFile(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Terjadi kesalahan saat memproses materi");
    } finally {
      setSubmitting(false);
    }
  }

  function handlePrefillFromCatalog(item: CatalogItem) {
    setMode("URL");
    setTitle(item.title);
    setDomain(item.suggestedDomain);
    setSourceType(item.kind === "book" ? "EBOOK" : "URL");
    setOriginalLanguage(item.language);
    setSourceUrl(item.url);
    setResultMsg(null);
    setErrorMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    await executeSearch(query);
  }

  return (
    <AppShell>
      <div className="rounded-3xl border border-brand-tint bg-gradient-to-r from-[#EAF3FF] to-[#F6FAFF] p-6 sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand shadow-sm">
          MinIO Vault + Penerjemah Teknis Indonesia
        </span>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-ink sm:text-3xl">
          Unggah &amp; Indeks Materi Belajar
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted">
          Unggah PDF, e-book, jurnal riset, atau tempel tautan artikel internasional. Worker AI di home server akan mengekstrak isi, membuat embedding vektor pgvector, dan menyusun rangkuman Bahasa Indonesia yang natural.
        </p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Form Unggah */}
        <form onSubmit={handleIngest} className="clean-card space-y-5 p-6 lg:col-span-6">
          <div className="flex flex-wrap gap-2 border-b border-subtle pb-4">
            <button
              type="button"
              onClick={() => {
                setMode("FILE");
                if (sourceType === "URL") setSourceType("PDF");
              }}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                mode === "FILE"
                  ? "bg-brand text-white shadow-sm"
                  : "bg-canvas text-muted hover:text-ink"
              }`}
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Unggah File ke MinIO</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("URL")}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                mode === "URL"
                  ? "bg-brand text-white shadow-sm"
                  : "bg-canvas text-muted hover:text-ink"
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>Ambil dari URL Artikel</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCatalog((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                showCatalog
                  ? "bg-pastel-mintBg text-pastel-mintText ring-1 ring-pastel-mintText/30"
                  : "bg-canvas text-muted hover:text-ink"
              }`}
            >
              <Library className="h-3.5 w-3.5" />
              <span>{showCatalog ? "Sembunyikan Katalog" : "Pilih dari Katalog E-Book"}</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink">
              Judul / Label Referensi
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Designing Data-Intensive Applications Bab 7"
              className="clean-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink">
                Bidang Belajar
              </label>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="clean-input mt-1.5 w-full px-3 py-2.5 text-sm"
              >
                <option value="SOFTWARE_AI">AI, Data &amp; Arsitektur Sistem</option>
                <option value="FOREIGN_LANG">Bahasa Pemrograman</option>
                <option value="CREATIVE_DIR">Framework &amp; Database</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">
                Format Sumber
              </label>
              <select
                value={mode === "URL" ? (sourceType === "EBOOK" ? "EBOOK" : "URL") : sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                className="clean-input mt-1.5 w-full px-3 py-2.5 text-sm"
              >
                {mode === "URL" ? (
                  <>
                    <option value="URL">Tautan URL</option>
                    <option value="EBOOK">E-Book (URL)</option>
                  </>
                ) : (
                  <>
                    <option value="PDF">Dokumen PDF</option>
                    <option value="EBOOK">E-Book</option>
                    <option value="PAPER">Jurnal Riset</option>
                    <option value="MARKDOWN">Markdown</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">
                Bahasa Asli
              </label>
              <input
                type="text"
                value={originalLanguage}
                onChange={(e) => setOriginalLanguage(e.target.value)}
                placeholder="en / ja / de"
                className="clean-input mt-1.5 w-full px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          {mode === "FILE" ? (
            <div>
              <label className="block text-xs font-semibold text-ink">
                Pilih Berkas (PDF / Teks / Markdown)
              </label>
              <input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="clean-input mt-1.5 w-full px-3 py-2 text-sm file:mr-4 file:rounded-full file:border-0 file:bg-brand-soft file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-brand"
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-ink">
                Tautan URL Sumber
              </label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://arxiv.org/pdf/... atau https://..."
                className="clean-input mt-1.5 w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
              {errorMsg}
            </div>
          )}

          {resultMsg && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">
              <p className="font-semibold">{resultMsg}</p>
              <Link
                href="/learn"
                className="mt-2 inline-block font-semibold text-brand hover:underline"
              >
                Buka Rangkuman Indonesia &amp; Buat Silabus →
              </Link>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary flex w-full items-center justify-center gap-2 py-3 text-sm"
          >
            <Sparkles className="h-4 w-4" />
            <span>
              {submitting
                ? "Mengekstrak, Menerjemahkan & Mengindeks..."
                : "Proses & Terjemahkan ke Bahasa Indonesia"}
            </span>
          </button>
        </form>

        {/* Pencarian Semantik */}
        <section className="clean-card p-6 lg:col-span-6">
          <div className="border-b border-subtle pb-4">
            <h2 className="font-display text-lg font-bold text-ink">
              Pencarian Pengetahuan Semantik (pgvector)
            </h2>
            <p className="mt-1 text-xs text-muted">
              Cari konsep atau bagian materi secara semantik dari seluruh dokumen yang sudah diproses.
            </p>
          </div>

          <form onSubmit={handleSearch} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari model mental, algoritma, atau teknik kreatif..."
              className="clean-input flex-1 px-4 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={searching}
              className="btn-primary inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{searching ? "Mencari..." : "Cari"}</span>
            </button>
          </form>

          <div className="mt-5 space-y-3">
            {matches.length === 0 ? (
              <div className="rounded-2xl bg-surfaceSoft py-10 text-center text-xs text-muted">
                Ketik kata kunci atau pertanyaan untuk mencari potongan materi dari database vektor.
              </div>
            ) : (
              matches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-subtle bg-surfaceSoft p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-brand">
                      {m.translated_title || m.title}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-muted">
                      Kecocokan {(m.similarity * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-5 text-xs leading-relaxed text-ink/80">
                    {m.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {showCatalog && (
        <div className="mt-6">
          <CatalogBrowser onSelectForForm={handlePrefillFromCatalog} />
        </div>
      )}
    </AppShell>
  );
}

export default function IngestPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-muted">Memuat halaman unggah materi...</div>
      }
    >
      <IngestContent />
    </Suspense>
  );
}
