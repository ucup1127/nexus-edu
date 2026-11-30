import fs from "node:fs";
import path from "node:path";

export type CatalogKind = "book" | "course" | "cast" | "more";
export type SuggestedDomain = "SOFTWARE_AI" | "FOREIGN_LANG" | "CREATIVE_DIR";

export interface CatalogItem {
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
}

export interface CatalogLanguageFacet {
  code: string;
  label: string;
  count: number;
}

export interface CatalogCategoryFacet {
  name: string;
  count: number;
}

export interface CatalogFile {
  generatedAt: string;
  sourceRepo: string;
  stats: {
    total: number;
    kinds: Record<CatalogKind, number>;
    languageCount: number;
  };
  languages: CatalogLanguageFacet[];
  items: CatalogItem[];
}

export interface CatalogQueryParams {
  q?: string;
  kind?: string;
  language?: string;
  category?: string;
  page?: number;
  limit?: number;
}

let cachedCatalog: CatalogFile | null = null;

function resolveCatalogPath(): string {
  const candidates = [
    path.resolve(process.cwd(), "src", "data", "free-programming-catalog.json"),
    path.resolve(process.cwd(), "apps", "web", "src", "data", "free-programming-catalog.json"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("Katalog free-programming-books tidak ditemukan. Jalankan npm run catalog:build.");
}

export function loadCatalog(): CatalogFile {
  if (cachedCatalog) return cachedCatalog;
  const raw = fs.readFileSync(resolveCatalogPath(), "utf8");
  cachedCatalog = JSON.parse(raw) as CatalogFile;
  return cachedCatalog;
}

export function queryCatalog(params: CatalogQueryParams) {
  const catalog = loadCatalog();
  const q = (params.q ?? "").trim().toLowerCase();
  const kind = (params.kind ?? "ALL").trim();
  const language = (params.language ?? "ALL").trim();
  const category = (params.category ?? "ALL").trim();
  const limit = Math.min(Math.max(params.limit ?? 24, 1), 60);
  const requestedPage = Math.max(params.page ?? 1, 1);

  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  // Compute kind counts for the active language + search query (before kind/category filter)
  const langAndQueryMatches = catalog.items.filter((item) => {
    if (language !== "ALL" && item.language !== language) return false;
    if (tokens.length > 0) {
      const hay = `${item.title} ${item.category} ${item.subcategory ?? ""} ${item.meta ?? ""}`.toLowerCase();
      for (const token of tokens) {
        if (!hay.includes(token)) return false;
      }
    }
    return true;
  });

  const activeKindCounts: Record<CatalogKind, number> = {
    book: 0,
    course: 0,
    cast: 0,
    more: 0,
  };
  for (const item of langAndQueryMatches) {
    activeKindCounts[item.kind] += 1;
  }

  // Filter by kind and language first so category facets reflect active kind+language
  const baseMatches = langAndQueryMatches.filter((item) => {
    if (kind !== "ALL" && item.kind !== kind) return false;
    return true;
  });

  // Compute dynamic category facets
  const catMap = new Map<string, number>();
  for (const item of baseMatches) {
    catMap.set(item.category, (catMap.get(item.category) ?? 0) + 1);
  }
  const categories: CatalogCategoryFacet[] = Array.from(catMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  // Apply category filter
  const filtered =
    category !== "ALL"
      ? baseMatches.filter((item) => item.category === category)
      : baseMatches;

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

  return {
    items,
    total,
    page,
    limit,
    totalPages,
    activeStats: {
      total: langAndQueryMatches.length,
      kinds: activeKindCounts,
    },
    stats: catalog.stats,
    languages: catalog.languages,
    categories: categories.slice(0, 120),
    generatedAt: catalog.generatedAt,
  };
}
