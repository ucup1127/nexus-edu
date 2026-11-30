import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ELEARNING_ROOT = path.resolve(__dirname, "..");
const DEFAULT_SOURCE_ROOT = path.resolve(ELEARNING_ROOT, "..", "free-programming-books-main");
const OUTPUT_PATH = path.resolve(
  ELEARNING_ROOT,
  "apps",
  "web",
  "src",
  "data",
  "free-programming-catalog.json"
);
const OUTPUT_ID_PATH = path.resolve(
  ELEARNING_ROOT,
  "apps",
  "web",
  "src",
  "data",
  "free-programming-catalog-id.json"
);

const SOURCE_FOLDERS = [
  { folder: "books", kind: "book" },
  { folder: "courses", kind: "course" },
  { folder: "casts", kind: "cast" },
  { folder: "more", kind: "more" },
];

const LANGUAGE_LABELS = {
  ar: "Arab",
  az: "Azerbaijan",
  bg: "Bulgaria",
  bn: "Bengali",
  ca: "Katalan",
  cs: "Ceko",
  "cs-cp": "Ceko & Slovakia",
  da: "Denmark",
  de: "Jerman",
  el: "Yunani",
  en: "Inggris",
  es: "Spanyol",
  et: "Estonia",
  fa_IR: "Persia (Farsi)",
  fi: "Finlandia",
  fr: "Prancis",
  he: "Ibrani",
  hi: "Hindi",
  hu: "Hungaria",
  hy: "Armenia",
  id: "Indonesia",
  it: "Italia",
  ja: "Jepang",
  kk: "Kazakh",
  km: "Khmer",
  kn: "Kannada",
  ko: "Korea",
  lv: "Latvia",
  ml: "Malayalam",
  mr: "Marathi",
  my: "Myanmar",
  ne: "Nepali",
  nl: "Belanda",
  no: "Norwegia",
  pa: "Punjabi",
  pl: "Polandia",
  pt_BR: "Portugis (Brasil)",
  pt_PT: "Portugis (Portugal)",
  ro: "Rumania",
  ru: "Rusia",
  si: "Sinhala",
  sk: "Slovakia",
  sl: "Slovenia",
  sr: "Serbia",
  sv: "Swedia",
  ta: "Tamil",
  te: "Telugu",
  th: "Thai",
  tr: "Turki",
  uk: "Ukraina",
  ur: "Urdu",
  uz: "Uzbek",
  vi: "Vietnam",
  zh: "Mandarin (Sederhana)",
  zh_TW: "Mandarin (Tradisional)",
};

const HTML_ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&rlm;": "",
  "&lrm;": "",
};

function cleanText(raw) {
  let out = raw;
  for (const [ent, rep] of Object.entries(HTML_ENTITIES)) {
    out = out.split(ent).join(rep);
  }
  // Strip inline HTML tags such as <a id="..."> or <br>
  out = out.replace(/<[^>]+>/g, " ");
  // Clean markdown emoji shortcodes & italic/code wrappers in metadata
  out = out.replace(/:construction:/g, "🚧");
  out = out.replace(/:card_file_box:/g, "📦");
  out = out.replace(/`edt\.?:`/gi, "Editor:");
  out = out.replace(/\*\(([^)]+)\)\*/g, "($1)");
  // Clean markdown escapes like \|
  out = out.replace(/\\([|\\*_[\]()])/g, "$1");
  return out.replace(/\s+/g, " ").trim();
}

function extractLanguageFromFilename(fileName) {
  const base = fileName.replace(/\.md$/i, "");
  // Special English aggregate files
  if (
    base === "free-programming-books-langs" ||
    base === "free-programming-books-subjects" ||
    base === "free-programming-cheatsheets" ||
    base === "free-programming-playgrounds" ||
    base === "problem-sets-competitive-programming"
  ) {
    return "en";
  }

  const patterns = [
    /^free-programming-books-(.+)$/,
    /^free-courses-(.+)$/,
    /^free-podcasts-screencasts-(.+)$/,
    /^free-programming-interactive-tutorials-(.+)$/,
    /^free-programming-playgrounds-(.+)$/,
  ];

  for (const pat of patterns) {
    const m = base.match(pat);
    if (m && m[1]) {
      return m[1];
    }
  }
  return "en";
}

function extractMoreSubkind(fileName) {
  if (fileName.includes("cheatsheets")) return "Cheatsheet";
  if (fileName.includes("interactive-tutorials")) return "Tutorial Interaktif";
  if (fileName.includes("playgrounds")) return "Playground";
  if (fileName.includes("problem-sets")) return "Latihan Soal";
  return "Referensi";
}

/**
 * Parse a markdown list item containing a link, supporting nested brackets in titles
 * e.g. `* [MySQL Tutorial [Full Course]](https://example.com) - Author (PDF)`
 */
function parseMarkdownLinkLine(line) {
  const bulletMatch = line.match(/^\s*[-*]\s+(.*)$/);
  if (!bulletMatch) return null;

  const rest = bulletMatch[1].trim();
  if (!rest.startsWith("[")) return null;

  // Walk brackets to handle nested [ ... ] inside title
  let depth = 0;
  let closeBracketIdx = -1;
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i];
    if (ch === "\\" && i + 1 < rest.length) {
      i++;
      continue;
    }
    if (ch === "[") depth++;
    else if (ch === "]") {
      depth--;
      if (depth === 0) {
        closeBracketIdx = i;
        break;
      }
    }
  }

  if (closeBracketIdx === -1) return null;
  const afterTitle = rest.slice(closeBracketIdx + 1);
  if (!afterTitle.startsWith("(")) return null;

  // Walk parentheses for URL (handles balanced parens in URLs like Wikipedia)
  let pDepth = 0;
  let closeParenIdx = -1;
  for (let i = 0; i < afterTitle.length; i++) {
    const ch = afterTitle[i];
    if (ch === "(") pDepth++;
    else if (ch === ")") {
      pDepth--;
      if (pDepth === 0) {
        closeParenIdx = i;
        break;
      }
    }
  }

  if (closeParenIdx === -1) return null;

  const rawTitle = rest.slice(1, closeBracketIdx);
  let rawUrl = afterTitle.slice(1, closeParenIdx).trim();
  const tail = afterTitle.slice(closeParenIdx + 1).trim();

  // Skip internal markdown anchors or relative .md index links
  if (!rawUrl || rawUrl.startsWith("#") || !rawUrl.includes(".")) {
    return null;
  }
  if (!/^https?:\/\//i.test(rawUrl)) {
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(rawUrl)) {
      rawUrl = `https://${rawUrl}`;
    } else {
      return null;
    }
  }

  // Extract trailing format tags like (PDF), (HTML), (EPUB), (screencast), (podcast)
  const formats = [];
  let cleanedTail = tail.replace(/\(\s*([^()]{1,40})\s*\)/g, (full, inner) => {
    const lower = inner.toLowerCase();
    if (
      /^(pdf|html|epub|mobi|kindle|markdown|md|screencast|podcast|video|slides|ebook|book|free|account required|email address required|registration required)/.test(
        lower
      )
    ) {
      formats.push(inner.trim());
      return "";
    }
    return full;
  });

  // Remove secondary links like ([2](...)) from author/meta string
  cleanedTail = cleanedTail.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  cleanedTail = cleanText(cleanedTail.replace(/^[-–—:,]\s*/, ""));

  const title = cleanText(rawTitle);
  if (!title) return null;

  return {
    title,
    url: rawUrl,
    meta: cleanedTail || null,
    formats,
  };
}

function inferDomain(category, subcategory, title) {
  const hay = `${category} ${subcategory ?? ""} ${title}`.toLowerCase();
  if (
    /(framework|react|next\.?js|vue|angular|svelte|django|flask|fastapi|laravel|spring|rails|express|nest|node|bootstrap|tailwind|database|sql|mysql|postgres|mongodb|nosql|redis|graphql|docker|kubernetes|devops|html|css|android|flutter|ios|web)/.test(
      hay
    )
  ) {
    return "CREATIVE_DIR";
  }
  if (
    /(python|javascript|typescript|java\b|c\+\+|cpp|c#|csharp|golang|\bgo\b|rust|php|ruby|swift|kotlin|dart|scala|elixir|erlang|haskell|clojure|lisp|perl|bash|shell|pascal|lua|r\b|assembly|fortran|julia|solidity)/.test(
      hay
    )
  ) {
    return "FOREIGN_LANG";
  }
  return "SOFTWARE_AI";
}

function isIndexOrMetaHeading(heading) {
  const lower = heading.toLowerCase().trim();
  return (
    lower === "index" ||
    lower === "table of contents" ||
    lower === "contents" ||
    lower === "0 - meta-lists" ||
    lower === "meta-lists"
  );
}

function parseMarkdownFile({ filePath, fileName, kind }) {
  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);
  const language = extractLanguageFromFilename(fileName);
  const moreSubkind = kind === "more" ? extractMoreSubkind(fileName) : null;

  let currentH2 = null;
  let currentH3 = null;
  let currentH4 = null;
  let inIndexSection = false;
  const items = [];

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = cleanText(headingMatch[2]);

      if (level <= 2) {
        currentH2 = headingText;
        currentH3 = null;
        currentH4 = null;
        inIndexSection = isIndexOrMetaHeading(headingText);
      } else if (level === 3) {
        currentH3 = headingText;
        currentH4 = null;
        inIndexSection = isIndexOrMetaHeading(headingText);
      } else if (level === 4) {
        currentH4 = headingText;
        inIndexSection = isIndexOrMetaHeading(headingText);
      }
      continue;
    }

    if (inIndexSection) continue;

    const parsed = parseMarkdownLinkLine(line);
    if (!parsed) continue;

    let category = currentH3 || currentH2 || moreSubkind || "Umum";
    let subcategory = currentH4 || null;

    // For files that use H2 as broad section and H3 as topic (or H3 as topic and H4 as subtopic)
    if (currentH2 && currentH3 && !isIndexOrMetaHeading(currentH2)) {
      category = currentH3;
      subcategory = currentH4 || currentH2;
    }

    const id = crypto
      .createHash("sha1")
      .update(`${kind}|${language}|${parsed.url}|${parsed.title}`)
      .digest("hex")
      .slice(0, 14);

    items.push({
      id,
      title: parsed.title,
      url: parsed.url,
      kind,
      language,
      category,
      subcategory,
      meta: parsed.meta,
      formats: parsed.formats,
      suggestedDomain: inferDomain(category, subcategory, parsed.title),
      sourceFile: fileName,
    });
  }

  return items;
}

function buildCatalog() {
  const sourceRoot = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_SOURCE_ROOT;
  if (!fs.existsSync(sourceRoot)) {
    console.error(`Source directory not found: ${sourceRoot}`);
    process.exit(1);
  }

  const allItems = [];
  const seen = new Set();

  for (const { folder, kind } of SOURCE_FOLDERS) {
    const dirPath = path.join(sourceRoot, folder);
    if (!fs.existsSync(dirPath)) continue;

    const files = fs
      .readdirSync(dirPath)
      .filter((f) => f.endsWith(".md"))
      .sort();

    for (const fileName of files) {
      const parsedItems = parseMarkdownFile({
        filePath: path.join(dirPath, fileName),
        fileName,
        kind,
      });

      for (const item of parsedItems) {
        const dedupKey = `${item.kind}|${item.language}|${item.url}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        allItems.push(item);
      }
    }
  }

  // Put Indonesian first, English second, then other languages
  allItems.sort((a, b) => {
    const prio = (lang) => (lang === "id" ? 0 : lang === "en" ? 1 : 2);
    const diff = prio(a.language) - prio(b.language);
    if (diff !== 0) return diff;
    return 0;
  });

  const kindCounts = { book: 0, course: 0, cast: 0, more: 0 };
  const langCounts = {};
  for (const item of allItems) {
    kindCounts[item.kind] = (kindCounts[item.kind] || 0) + 1;
    langCounts[item.language] = (langCounts[item.language] || 0) + 1;
  }

  const languages = Object.entries(langCounts)
    .map(([code, count]) => ({
      code,
      label: LANGUAGE_LABELS[code] || code.toUpperCase(),
      count,
    }))
    .sort((a, b) => {
      // Pin id and en at top, then sort by count desc
      const priority = { id: 0, en: 1 };
      const pa = priority[a.code] ?? 99;
      const pb = priority[b.code] ?? 99;
      if (pa !== pb) return pa - pb;
      return b.count - a.count;
    });

  const output = {
    generatedAt: new Date().toISOString(),
    sourceRepo: "EbookFoundation/free-programming-books",
    stats: {
      total: allItems.length,
      kinds: kindCounts,
      languageCount: languages.length,
    },
    languages,
    items: allItems,
  };

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output));

  // Also emit a compact Indonesian-only catalog for ultra-fast default loads
  const idItems = allItems.filter((item) => item.language === "id");
  const idKindCounts = { book: 0, course: 0, cast: 0, more: 0 };
  for (const item of idItems) {
    idKindCounts[item.kind] = (idKindCounts[item.kind] || 0) + 1;
  }
  const idOutput = {
    generatedAt: output.generatedAt,
    sourceRepo: output.sourceRepo,
    stats: {
      total: idItems.length,
      kinds: idKindCounts,
      languageCount: languages.length,
    },
    languages,
    items: idItems,
  };
  fs.writeFileSync(OUTPUT_ID_PATH, JSON.stringify(idOutput));

  const sizeMb = (fs.statSync(OUTPUT_PATH).size / (1024 * 1024)).toFixed(2);
  const idSizeKb = (fs.statSync(OUTPUT_ID_PATH).size / 1024).toFixed(1);
  console.log(
    `Built catalog: ${allItems.length} items across ${languages.length} languages (${sizeMb} MB) + ID fast slice (${idSizeKb} KB)`
  );
  console.log("Kinds:", kindCounts);
}

buildCatalog();
