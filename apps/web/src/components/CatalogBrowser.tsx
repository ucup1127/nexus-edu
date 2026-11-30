"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileCode2,
  Headphones,
  Library,
  Loader2,
  PlaySquare,
  Search,
  Sparkles,
} from "lucide-react";
import { DOMAIN_META } from "@/lib/utils";

export type CatalogKind = "book" | "course" | "cast" | "more";
export type SuggestedDomain = "SOFTWARE_AI" | "FOREIGN_LANG" | "CREATIVE_DIR";

export type CatalogItem = {
  id: string;
  title: string;
  url: string;
  kind: CatalogKind;
  language: string;
  category: string;
  subcategory: string | null;
  meta: string | null;
  formats: string[];
  suggestedDomain: SuggestedDomain;
  sourceFile: string;
  ingestedMaterial?: {
    id: string;
    status: string;
  } | null;
};

type LanguageFacet = {
  code: string;
  label: string;
  count: number;
};

type CategoryFacet = {
  name: string;
  count: number;
};

type CatalogResponse = {
  items: CatalogItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  activeStats: {
    total: number;
    kinds: Record<CatalogKind, number>;
  };
  stats: {
    total: number;
    kinds: Record<CatalogKind, number>;
    languageCount: number;
  };
  languages: LanguageFacet[];
  categories: CategoryFacet[];
};

const KIND_TABS: Array<{
  key: "ALL" | CatalogKind;
  label: string;
  icon: typeof BookOpen;
}> = [
  { key: "ALL", label: "Semua", icon: Library },
  { key: "book", label: "E-Book", icon: BookOpen },
  { key: "course", label: "Kursus", icon: PlaySquare },
  { key: "cast", label: "Podcast & Video", icon: Headphones },
  { key: "more", label: "Cheatsheet & Latihan", icon: FileCode2 },
];

const QUICK_FILTERS = [
  "Python",
  "JavaScript",
  "React",
  "Go",
  "Rust",
  "Docker",
  "Machine Learning",
  "Algorithms",
  "Laravel",
];

const KIND_BADGE: Record<CatalogKind, { label: string; cls: string }> = {
  book: { label: "E-Book", cls: "bg-brand-soft text-brand" },
  course: { label: "Kursus", cls: "bg-pastel-mintBg text-pastel-mintText" },
  cast: { label: "Podcast/Cast", cls: "bg-pastel-purpleBg text-pastel-purpleText" },
  more: { label: "Referensi/Latihan", cls: "bg-pastel-coralBg text-pastel-coralText" },
};

export function CatalogBrowser({
  onMaterialIngested,
  onSelectForForm,
}: {
  onMaterialIngested?: () => void;
  onSelectForForm?: (item: CatalogItem) => void;
}) {
  const [queryInput, setQueryInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [kind, setKind] = useState<"ALL" | CatalogKind>("ALL");
  const [language, setLanguage] = useState("id");
  const [category, setCategory] = useState("ALL");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<CatalogResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [ingestingId, setIngestingId] = useState<string | null>(null);
  const [ingestedLocal, setIngestedLocal] = useState<Record<string, boolean>>({});
  const [ingestFeedback, setIngestFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const fetchCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({
        q: appliedQuery,
        kind,
        language,
        category,
        page: String(page),
        limit: "18",
      });
      const res = await fetch(`/api/catalog?${sp.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memuat katalog");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat katalog");
    } finally {
      setLoading(false);
    }
  }, [appliedQuery, kind, language, category, page]);

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setAppliedQuery(queryInput.trim());
  }

  function handleQuickFilter(keyword: string) {
    setQueryInput(keyword);
    setAppliedQuery(keyword);
    setCategory("ALL");
    setPage(1);
  }

  function handleKindChange(nextKind: "ALL" | CatalogKind) {
    setKind(nextKind);
    setCategory("ALL");
    setPage(1);
  }

  function handleLanguageChange(nextLang: string) {
    setLanguage(nextLang);
    setCategory("ALL");
    setPage(1);
  }

  async function handleIngestItem(item: CatalogItem) {
    setIngestingId(item.id);
    setIngestFeedback(null);
    try {
      const res = await fetch("/api/materials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: item.title,
          domain: item.suggestedDomain,
          sourceType: item.kind === "book" ? "EBOOK" : "URL",
          originalLanguage: item.language,
          sourceUrl: item.url,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal merangkum materi");

      setIngestedLocal((prev) => ({ ...prev, [item.id]: true }));
      setIngestFeedback({
        type: "success",
        message: `Berhasil meng-ingest "${json.ingestResult?.translated_title ?? item.title}" (${json.ingestResult?.chunk_count ?? 0} potongan vektor).`,
      });
      onMaterialIngested?.();
    } catch (err) {
      setIngestFeedback({
        type: "error",
        message:
          err instanceof Error
            ? `Gagal meng-ingest "${item.title}": ${err.message}`
            : `Gagal meng-ingest "${item.title}"`,
      });
    } finally {
      setIngestingId(null);
    }
  }

  const languageLabelMap = new Map(
    (data?.languages ?? []).map((l) => [l.code, l.label])
  );

  return (
    <section className="clean-card border-brand-tint bg-gradient-to-br from-[#FFFFFF] via-[#F9FBFF] to-[#EFF6FF] p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
            <Library className="h-3.5 w-3.5" />
            <span>Katalog Free Programming Books • Default Bahasa Indonesia</span>
          </span>
          <h2 className="mt-2.5 font-display text-xl font-extrabold text-ink sm:text-2xl">
            Jelajahi {data ? data.activeStats.total.toLocaleString("id-ID") : "336"} E-Book, Kursus &amp; Referensi{" "}
            {language === "ALL"
              ? "Semua Bahasa"
              : `Bahasa ${languageLabelMap.get(language) ?? language}`}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Menampilkan materi berbahasa <strong className="text-ink">{language === "ALL" ? "semua bahasa" : (languageLabelMap.get(language) ?? language)}</strong> secara default. Klik{" "}
            <strong className="text-ink">Ingest &amp; Ringkas AI</strong> untuk memproses dan menyimpannya ke perpustakaan pgvector kamu.
          </p>
        </div>

        {data && (
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                handleLanguageChange("id");
              }}
              className={`rounded-full border px-3 py-1.5 font-semibold transition ${
                language === "id"
                  ? "border-brand bg-brand text-white"
                  : "border-subtle bg-white text-ink hover:border-brand/40"
              }`}
            >
              🇮🇩 Bahasa Indonesia (
              {data.languages.find((l) => l.code === "id")?.count ?? 0})
            </button>
            <button
              type="button"
              onClick={() => {
                handleLanguageChange("en");
              }}
              className={`rounded-full border px-3 py-1.5 font-semibold transition ${
                language === "en"
                  ? "border-brand bg-brand text-white"
                  : "border-subtle bg-white text-ink hover:border-brand/40"
              }`}
            >
              🌐 Inggris (
              {data.languages.find((l) => l.code === "en")?.count.toLocaleString("id-ID") ?? 0})
            </button>
          </div>
        )}
      </div>

      {/* Tab Jenis Resource */}
      <div className="mt-5 flex flex-wrap gap-2 border-b border-subtle pb-4">
        {KIND_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = kind === tab.key;
          const count =
            tab.key === "ALL"
              ? data?.activeStats.total
              : data?.activeStats.kinds[tab.key];

          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleKindChange(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-brand text-white shadow-sm"
                  : "bg-white text-muted ring-1 ring-subtle hover:text-ink"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {typeof count === "number" && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? "bg-white/20 text-white" : "bg-surfaceSoft text-muted"
                  }`}
                >
                  {count.toLocaleString("id-ID")}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bar Pencarian & Filter */}
      <form onSubmit={handleSearchSubmit} className="mt-4 grid gap-3 lg:grid-cols-12">
        <div className="relative lg:col-span-5">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Cari judul buku, topik, penulis (misal: Python, Kubernetes, React)..."
            className="clean-input w-full py-2.5 pl-10 pr-4 text-sm"
          />
        </div>

        <div className="lg:col-span-3">
          <select
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="clean-input w-full px-3 py-2.5 text-sm"
          >
            <option value="ALL">Semua Bahasa ({data?.stats.languageCount ?? 53})</option>
            {(data?.languages ?? []).map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label} ({lang.code}) — {lang.count.toLocaleString("id-ID")}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="clean-input w-full px-3 py-2.5 text-sm"
          >
            <option value="ALL">Semua Kategori / Topik</option>
            {(data?.categories ?? []).map((cat) => (
              <option key={cat.name} value={cat.name}>
                {cat.name} ({cat.count})
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-1">
          <button
            type="submit"
            disabled={loading}
            className="btn-primary flex w-full items-center justify-center gap-1.5 py-2.5 text-xs"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Cari</span>
          </button>
        </div>
      </form>

      {/* Quick Topic Pills */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted">Topik cepat:</span>
        {QUICK_FILTERS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => handleQuickFilter(tag)}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              appliedQuery.toLowerCase() === tag.toLowerCase()
                ? "border-brand bg-brand-soft text-brand"
                : "border-subtle bg-white text-ink hover:border-brand/40"
            }`}
          >
            {tag}
          </button>
        ))}
        {(appliedQuery || kind !== "ALL" || language !== "id" || category !== "ALL") && (
          <button
            type="button"
            onClick={() => {
              setQueryInput("");
              setAppliedQuery("");
              setKind("ALL");
              setLanguage("id");
              setCategory("ALL");
              setPage(1);
            }}
            className="text-xs font-semibold text-brand hover:underline"
          >
            Reset ke Bahasa Indonesia
          </button>
        )}
      </div>

      {ingestFeedback && (
        <div
          className={`mt-4 rounded-2xl border p-3.5 text-xs font-medium ${
            ingestFeedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {ingestFeedback.message}
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Hasil Katalog */}
      <div className="mt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            Menampilkan{" "}
            <strong className="text-ink">
              {data ? data.items.length : 0}
            </strong>{" "}
            dari{" "}
            <strong className="text-ink">
              {data ? data.total.toLocaleString("id-ID") : 0}
            </strong>{" "}
            resource cocok
          </span>
          {data && (
            <span>
              Halaman {data.page} / {data.totalPages}
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-subtle bg-white py-14 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-brand" />
            <span>Memuat katalog e-book &amp; kursus...</span>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="rounded-2xl border border-subtle bg-white py-14 text-center text-sm text-muted">
            Tidak ada resource yang cocok dengan filter tersebut. Coba kata kunci atau bahasa lain.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {data.items.map((item) => {
              const kindBadge = KIND_BADGE[item.kind];
              const domainMeta = DOMAIN_META[item.suggestedDomain];
              const isIngested =
                Boolean(ingestedLocal[item.id]) || Boolean(item.ingestedMaterial);
              const isIngesting = ingestingId === item.id;
              const langLabel = languageLabelMap.get(item.language) ?? item.language;

              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-2xl border border-subtle bg-white p-4 shadow-sm transition hover:border-brand/30"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${kindBadge.cls}`}
                      >
                        {kindBadge.label}
                      </span>
                      <span className="rounded-full bg-surfaceSoft px-2 py-0.5 text-[10px] font-semibold text-ink">
                        {langLabel} ({item.language})
                      </span>
                      {item.formats.map((fmt) => (
                        <span
                          key={fmt}
                          className="rounded-full border border-subtle px-2 py-0.5 font-mono text-[10px] font-semibold text-muted"
                        >
                          {fmt}
                        </span>
                      ))}
                    </div>

                    <h3 className="mt-2.5 line-clamp-2 font-display text-sm font-bold text-ink">
                      {item.title}
                    </h3>

                    <p className="mt-1 text-xs font-medium text-brand">
                      {item.category}
                      {item.subcategory ? ` • ${item.subcategory}` : ""}
                    </p>

                    {item.meta && (
                      <p className="mt-1 line-clamp-2 text-xs text-muted">
                        {item.meta}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 space-y-2 border-t border-subtle pt-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                      <span
                        className={`rounded-full border px-2 py-0.5 font-semibold ${domainMeta.badge}`}
                      >
                        {domainMeta.short}
                      </span>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-ink hover:text-brand"
                      >
                        <span>Buka Sumber</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {isIngested ? (
                        <span className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-pastel-mintBg px-3 py-1.5 text-xs font-semibold text-pastel-mintText">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Sudah di Perpustakaan</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleIngestItem(item)}
                          disabled={isIngesting}
                          className="btn-primary inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-1.5 text-xs"
                        >
                          {isIngesting ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Memproses AI...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5" />
                              <span>Ingest &amp; Ringkas AI</span>
                            </>
                          )}
                        </button>
                      )}

                      {onSelectForForm && (
                        <button
                          type="button"
                          onClick={() => onSelectForForm(item)}
                          className="btn-secondary px-3 py-1.5 text-xs"
                        >
                          Isi Form
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4">
            <p className="text-xs text-muted">
              Halaman <strong className="text-ink">{data.page}</strong> dari{" "}
              <strong className="text-ink">{data.totalPages}</strong>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs disabled:opacity-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                type="button"
                disabled={data.page >= data.totalPages || loading}
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                className="btn-secondary inline-flex items-center gap-1 px-3 py-1.5 text-xs disabled:opacity-50"
              >
                <span>Berikutnya</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
