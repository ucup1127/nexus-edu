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

interface IndexedCatalog {
  file: CatalogFile;
  searchHay: string[];
}

let cachedFull: IndexedCatalog | null = null;
let cachedIdOnly: IndexedCatalog | null = null;

function resolveDataFile(fileName: string): string {
  const candidates = [
    path.resolve(process.cwd(), "src", "data", fileName),
    path.resolve(process.cwd(), "apps", "web", "src", "data", fileName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    `File katalog ${fileName} tidak ditemukan. Jalankan npm run catalog:build.`
  );
}

function buildIndex(file: CatalogFile): IndexedCatalog {
  const searchHay = file.items.map((item) =>
    `${item.title} ${item.category} ${item.subcategory ?? ""} ${item.meta ?? ""}`.toLowerCase()
  );
  return { file, searchHay };
}

function loadCatalogForLanguage(language: string): IndexedCatalog {
  if (language === "id") {
    if (cachedIdOnly) return cachedIdOnly;
    try {
      const raw = fs.readFileSync(
        resolveDataFile("free-programming-catalog-id.json"),
        "utf8"
      );
      cachedIdOnly = buildIndex(JSON.parse(raw) as CatalogFile);
      return cachedIdOnly;
    } catch {
      // Fallback to full catalog if fast slice isn't present
    }
  }

  if (cachedFull) return cachedFull;
  const raw = fs.readFileSync(
    resolveDataFile("free-programming-catalog.json"),
    "utf8"
  );
  cachedFull = buildIndex(JSON.parse(raw) as CatalogFile);
  return cachedFull;
}

export function queryCatalog(params: CatalogQueryParams) {
  const q = (params.q ?? "").trim().toLowerCase();
  const kind = (params.kind ?? "ALL").trim();
  const language = (params.language ?? "id").trim();
  const category = (params.category ?? "ALL").trim();
  const limit = Math.min(Math.max(params.limit ?? 24, 1), 60);
  const requestedPage = Math.max(params.page ?? 1, 1);

  const { file: catalog, searchHay } = loadCatalogForLanguage(language);
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  const langAndQueryMatches: CatalogItem[] = [];
  const activeKindCounts: Record<CatalogKind, number> = {
    book: 0,
    course: 0,
    cast: 0,
    more: 0,
  };

  for (let i = 0; i < catalog.items.length; i++) {
    const item = catalog.items[i];
    if (language !== "ALL" && item.language !== language) continue;
    if (tokens.length > 0) {
      const hay = searchHay[i];
      let matched = true;
      for (let t = 0; t < tokens.length; t++) {
        if (!hay.includes(tokens[t])) {
          matched = false;
          break;
        }
      }
      if (!matched) continue;
    }
    langAndQueryMatches.push(item);
    activeKindCounts[item.kind] += 1;
  }

  const baseMatches =
    kind === "ALL"
      ? langAndQueryMatches
      : langAndQueryMatches.filter((item) => item.kind === kind);

  const catMap = new Map<string, number>();
  for (const item of baseMatches) {
    catMap.set(item.category, (catMap.get(item.category) ?? 0) + 1);
  }
  const categories: CatalogCategoryFacet[] = Array.from(catMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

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
