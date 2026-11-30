import crypto from "node:crypto";
import { LearningDomain, MaterialSourceType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  geminiEmbedTexts,
  geminiStructured,
  geminiWebSearch,
  getCodingModel,
  getPrimaryModel,
  type WebCitation,
} from "@/lib/gemini";

// -----------------------------------------------------------------------------
// Shared Helpers
// -----------------------------------------------------------------------------

function stripHtmlToReadableText(html: string): string {
  // Remove scripts, styles, nav, footer, noscript blocks
  let cleaned = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, " ")
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, " ");

  // Prefer <article> or <main> if present and substantial
  const articleMatch = cleaned.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = cleaned.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const candidate =
    (articleMatch?.[1] && articleMatch[1].length > 500 ? articleMatch[1] : null) ??
    (mainMatch?.[1] && mainMatch[1].length > 500 ? mainMatch[1] : null) ??
    cleaned;

  // Preserve block breaks before stripping tags
  const withBreaks = candidate
    .replace(/<\/(p|div|li|h[1-6]|tr|pre|blockquote|section)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

  return withBreaks
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 2)
    .join("\n");
}

function chunkText(text: string, chunkSize = 1400, overlap = 180): string[] {
  const cleaned = text.replace(/\n{3,}/g, "\n\n").trim();
  if (!cleaned) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length) {
    let end = Math.min(cleaned.length, start + chunkSize);
    if (end < cleaned.length) {
      const boundary = Math.max(
        cleaned.lastIndexOf("\n\n", end),
        cleaned.lastIndexOf(". ", end)
      );
      if (boundary > start + Math.floor(chunkSize / 2)) {
        end = boundary + 1;
      }
    }
    const piece = cleaned.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= cleaned.length) break;
    start = Math.max(0, end - overlap);
  }
  return chunks.slice(0, 16);
}

async function storeMaterialChunks(materialId: string, fullText: string) {
  const chunks = chunkText(fullText);
  if (chunks.length === 0) return 0;

  let embeddings: number[][] = [];
  try {
    embeddings = await geminiEmbedTexts(chunks, 768);
  } catch {
    embeddings = [];
  }

  await prisma.materialChunk.deleteMany({ where: { materialId } });

  const valuesSql: string[] = [];
  const params: unknown[] = [];

  for (let idx = 0; idx < chunks.length; idx++) {
    const id = `chk_${crypto.randomBytes(10).toString("hex")}`;
    const content = chunks[idx];
    const tokenCount = Math.max(1, Math.floor(content.length / 4));
    const vec = embeddings[idx];
    const base = params.length;

    if (vec && vec.length === 768) {
      valuesSql.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}::vector, NOW())`
      );
      params.push(id, materialId, idx, content, tokenCount, `[${vec.join(",")}]`);
    } else {
      valuesSql.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, NULL, NOW())`
      );
      params.push(id, materialId, idx, content, tokenCount);
    }
  }

  if (valuesSql.length > 0) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "MaterialChunk" (id, "materialId", "chunkIndex", content, "tokenCount", embedding, "createdAt")
       VALUES ${valuesSql.join(", ")}`,
      ...params
    );
  }

  return chunks.length;
}

// -----------------------------------------------------------------------------
// 1. Serverless URL / File Ingestion & Indonesian Synthesis
// -----------------------------------------------------------------------------

interface SynthesisResult {
  translated_title: string;
  executive_summary_md: string;
  key_concepts: string[];
  mental_models: string[];
  glossary: Array<{
    term: string;
    indonesian_translation: string;
    definition: string;
  }>;
  practical_takeaways: string[];
}

const SYNTHESIS_SCHEMA = {
  type: "object",
  properties: {
    translated_title: { type: "string" },
    executive_summary_md: { type: "string" },
    key_concepts: { type: "array", items: { type: "string" } },
    mental_models: { type: "array", items: { type: "string" } },
    glossary: {
      type: "array",
      items: {
        type: "object",
        properties: {
          term: { type: "string" },
          indonesian_translation: { type: "string" },
          definition: { type: "string" },
        },
        required: ["term", "indonesian_translation", "definition"],
      },
    },
    practical_takeaways: { type: "array", items: { type: "string" } },
  },
  required: [
    "translated_title",
    "executive_summary_md",
    "key_concepts",
    "mental_models",
    "glossary",
    "practical_takeaways",
  ],
};

async function fetchRemoteResource(sourceUrl: string): Promise<{
  text?: string;
  pdfBase64?: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(sourceUrl);
  } catch {
    throw new Error("URL tidak valid.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Hanya URL http/https yang didukung.");
  }

  const host = parsed.hostname.toLowerCase();
  if (host.includes("youtube.com") || host.includes("youtu.be")) {
    throw new Error(
      "Tautan video YouTube belum didukung untuk ekstraksi teks otomatis. Buka tautan langsung atau pilih materi berbentuk buku/artikel/GitHub."
    );
  }

  const res = await fetch(sourceUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (compatible; NEXUS-EDU/1.0; +https://nexus-edu.local)",
      Accept: "text/html,application/xhtml+xml,application/pdf,text/plain,text/markdown,*/*",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(25_000),
  });

  if (!res.ok) {
    throw new Error(`Sumber mengembalikan status HTTP ${res.status}.`);
  }

  const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
  if (
    contentType.includes("application/pdf") ||
    sourceUrl.toLowerCase().endsWith(".pdf")
  ) {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 15 * 1024 * 1024) {
      throw new Error(
        "Ukuran PDF eksternal terlalu besar (>15 MB) untuk diproses serverless. Unggah file secara lokal atau jalankan Python worker."
      );
    }
    return { pdfBase64: buf.toString("base64") };
  }

  const rawText = await res.text();
  if (
    contentType.includes("text/plain") ||
    contentType.includes("text/markdown") ||
    sourceUrl.toLowerCase().endsWith(".md") ||
    sourceUrl.toLowerCase().endsWith(".txt")
  ) {
    return { text: rawText };
  }

  return { text: stripHtmlToReadableText(rawText) };
}

export async function ingestMaterialDirect({
  materialId,
  title,
  domain,
  sourceType,
  originalLanguage,
  sourceUrl,
  fileBuffer,
  fileName,
}: {
  materialId: string;
  title: string;
  domain: LearningDomain;
  sourceType: MaterialSourceType;
  originalLanguage: string;
  sourceUrl?: string | null;
  fileBuffer?: Buffer | null;
  fileName?: string | null;
}) {
  await prisma.material.update({
    where: { id: materialId },
    data: { status: "PROCESSING", errorMessage: null },
  });

  try {
    let extractedText = "";
    let pdfBase64: string | undefined;

    if (fileBuffer && fileBuffer.byteLength > 0) {
      const lowerName = (fileName ?? "").toLowerCase();
      if (sourceType === "PDF" || lowerName.endsWith(".pdf")) {
        if (fileBuffer.byteLength > 15 * 1024 * 1024) {
          throw new Error("Ukuran PDF melebihi 15 MB untuk mode serverless.");
        }
        pdfBase64 = fileBuffer.toString("base64");
      } else {
        extractedText = fileBuffer.toString("utf8");
      }
    } else if (sourceUrl) {
      const remote = await fetchRemoteResource(sourceUrl);
      pdfBase64 = remote.pdfBase64;
      extractedText = remote.text ?? "";
    } else {
      throw new Error("Sumber URL atau file harus disediakan.");
    }

    if (!pdfBase64 && extractedText.trim().length < 50) {
      throw new Error(
        "Konten teks yang berhasil diambil terlalu pendek atau diblokir oleh situs sumber."
      );
    }

    const systemInstruction =
      "Anda adalah Principal Research Synthesizer & Pendidik Teknis Senior di NEXUS-EDU. " +
      "Tugas Anda menyusun rangkuman materi yang lengkap, terstruktur seperti panduan belajar/tutorial berbahasa Indonesia yang natural, akurat, dan mudah dipahami.";

    const contentSection = pdfBase64
      ? "Baca dokumen PDF terlampir secara menyeluruh."
      : `Konten Ekstrak (maksimal 26.000 karakter):\n---\n${extractedText.slice(0, 26_000)}\n---`;

    const prompt = `
Materi Sumber:
- Judul Asli: ${title}
- Domain: ${domain}
- Bahasa Asli: ${originalLanguage}
${sourceUrl ? `- URL: ${sourceUrl}` : ""}

${contentSection}

Susun sintesis pengetahuan terstruktur dalam Bahasa Indonesia:
1. translated_title: Judul natural Bahasa Indonesia.
2. executive_summary_md: Ringkasan materi yang LENGKAP dan mendalam (format Markdown dengan subjudul, penjelasan konsep langkah demi langkah, dan contoh bila ada) agar pembaca benar-benar paham inti bukunya/materinya.
3. key_concepts: 5-8 konsep kunci paling penting.
4. mental_models: 3-5 prinsip utama / pola pikir penting.
5. glossary: 6-10 istilah penting beserta terjemahan & definisi ringkas Bahasa Indonesia.
6. practical_takeaways: 4-6 langkah praktis yang bisa langsung dipraktikkan.
`;

    const synthesis = await geminiStructured<SynthesisResult>({
      prompt,
      systemInstruction,
      schema: SYNTHESIS_SCHEMA,
      inlinePdfBase64: pdfBase64,
    });

    const textForChunks =
      extractedText.trim().length >= 50
        ? extractedText
        : `${synthesis.translated_title}\n\n${synthesis.executive_summary_md}`;

    const chunkCount = await storeMaterialChunks(materialId, textForChunks);

    await prisma.material.update({
      where: { id: materialId },
      data: {
        translatedTitle: synthesis.translated_title,
        indonesianSummary: synthesis.executive_summary_md,
        structuredNotes: {
          keyConcepts: synthesis.key_concepts,
          mentalModels: synthesis.mental_models,
          glossary: synthesis.glossary,
          practicalTakeaways: synthesis.practical_takeaways,
        },
        rawExcerpt: textForChunks.slice(0, 4000),
        chunkCount,
        status: "READY",
        errorMessage: null,
      },
    });

    return {
      material_id: materialId,
      status: "READY",
      translated_title: synthesis.translated_title,
      chunk_count: chunkCount,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memproses materi";
    await prisma.material.update({
      where: { id: materialId },
      data: { status: "FAILED", errorMessage: message },
    });
    throw err;
  }
}

// -----------------------------------------------------------------------------
// 2. Serverless Material Discovery (Saran Materi AI)
// -----------------------------------------------------------------------------

const SUGGEST_SCHEMA = {
  type: "object",
  properties: {
    topic_name: { type: "string" },
    recommended_domain: {
      type: "string",
      enum: ["SOFTWARE_AI", "FOREIGN_LANG", "CREATIVE_DIR"],
    },
    topic_summary: { type: "string" },
    learning_steps: { type: "array", items: { type: "string" } },
    recommended_resources: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          url: { type: "string" },
          resource_type: {
            type: "string",
            enum: ["DOCS", "ARTICLE", "GITHUB_REPO", "PAPER"],
          },
          difficulty: {
            type: "string",
            enum: ["FOUNDATION", "INTERMEDIATE", "ADVANCED"],
          },
          why_recommended: { type: "string" },
          can_auto_ingest: { type: "boolean" },
        },
        required: [
          "title",
          "url",
          "resource_type",
          "difficulty",
          "why_recommended",
          "can_auto_ingest",
        ],
      },
    },
    capstone_project_idea: { type: "string" },
  },
  required: [
    "topic_name",
    "recommended_domain",
    "topic_summary",
    "learning_steps",
    "recommended_resources",
    "capstone_project_idea",
  ],
};

export async function suggestMaterialsDirect({
  topic,
  targetLevel,
}: {
  topic: string;
  targetLevel: string;
}) {
  const webResearch = await geminiWebSearch({
    prompt: `Cari dokumentasi resmi, tutorial terbaik, dan repository GitHub rujukan untuk mempelajari topik "${topic}" pada tingkat ${targetLevel}. Cantumkan URL valid dan alasan mengapa sumber itu bagus.`,
  });

  const structured = await geminiStructured<{
    topic_name: string;
    recommended_domain: LearningDomain;
    topic_summary: string;
    learning_steps: string[];
    recommended_resources: Array<{
      title: string;
      url: string;
      resource_type: "DOCS" | "ARTICLE" | "GITHUB_REPO" | "PAPER";
      difficulty: "FOUNDATION" | "INTERMEDIATE" | "ADVANCED";
      why_recommended: string;
      can_auto_ingest: boolean;
    }>;
    capstone_project_idea: string;
  }>({
    prompt: `
Topik yang ingin dipelajari: ${topic}
Target level: ${targetLevel}

Hasil pencarian web:
${webResearch.text}

Kutipan URL:
${JSON.stringify(webResearch.citations)}

Susun rencana belajar ringkas dan 4-6 sumber rujukan valid berbahasa Indonesia (gunakan URL nyata dari hasil pencarian di atas).
`,
    schema: SUGGEST_SCHEMA,
  });

  return structured;
}

// -----------------------------------------------------------------------------
// 3. Kursus Tutorial Bertahap: Materi Full per Sesi + Kuis Pilihan Ganda + Proyek Akhir
// -----------------------------------------------------------------------------

export interface CourseQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CourseSessionModule {
  sessionNumber: number;
  title: string;
  estimatedMinutes: number;
  objectives: string[];
  tutorialMarkdown: string;
  keyTakeaways: string[];
  quiz: CourseQuizQuestion[];
  userAnswers?: number[];
  quizScore?: number;
  completed?: boolean;
}

interface GeneratedCourseOutput {
  title: string;
  description: string;
  sessions: Array<{
    session_number: number;
    title: string;
    estimated_minutes: number;
    objectives: string[];
    tutorial_markdown: string;
    key_takeaways: string[];
    quiz: Array<{
      question: string;
      options: string[];
      correct_index: number;
      explanation: string;
    }>;
  }>;
  capstone_project: {
    title: string;
    difficulty: "FOUNDATION" | "INTERMEDIATE" | "ADVANCED" | "PRINCIPAL";
    estimated_minutes: number;
    problem_statement: string;
    real_world_context: string;
    technical_constraints: string[];
    acceptance_criteria: Array<{
      id: string;
      criterion: string;
      weight: number;
      verification_method: string;
    }>;
    grading_rubric: {
      passing_score: number;
      dimensions: Array<{
        name: string;
        max_points: number;
        description: string;
      }>;
    };
  };
}

const COURSE_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    description: { type: "string" },
    sessions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          session_number: { type: "integer" },
          title: { type: "string" },
          estimated_minutes: { type: "integer" },
          objectives: { type: "array", items: { type: "string" } },
          tutorial_markdown: { type: "string" },
          key_takeaways: { type: "array", items: { type: "string" } },
          quiz: {
            type: "array",
            items: {
              type: "object",
              properties: {
                question: { type: "string" },
                options: { type: "array", items: { type: "string" } },
                correct_index: { type: "integer" },
                explanation: { type: "string" },
              },
              required: ["question", "options", "correct_index", "explanation"],
            },
          },
        },
        required: [
          "session_number",
          "title",
          "estimated_minutes",
          "objectives",
          "tutorial_markdown",
          "key_takeaways",
          "quiz",
        ],
      },
    },
    capstone_project: {
      type: "object",
      properties: {
        title: { type: "string" },
        difficulty: {
          type: "string",
          enum: ["FOUNDATION", "INTERMEDIATE", "ADVANCED", "PRINCIPAL"],
        },
        estimated_minutes: { type: "integer" },
        problem_statement: { type: "string" },
        real_world_context: { type: "string" },
        technical_constraints: { type: "array", items: { type: "string" } },
        acceptance_criteria: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              criterion: { type: "string" },
              weight: { type: "integer" },
              verification_method: { type: "string" },
            },
            required: ["id", "criterion", "weight", "verification_method"],
          },
        },
        grading_rubric: {
          type: "object",
          properties: {
            passing_score: { type: "integer" },
            dimensions: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  max_points: { type: "integer" },
                  description: { type: "string" },
                },
                required: ["name", "max_points", "description"],
              },
            },
          },
          required: ["passing_score", "dimensions"],
        },
      },
      required: [
        "title",
        "difficulty",
        "estimated_minutes",
        "problem_statement",
        "real_world_context",
        "technical_constraints",
        "acceptance_criteria",
        "grading_rubric",
      ],
    },
  },
  required: ["title", "description", "sessions", "capstone_project"],
};

export async function generateCourseSyllabusDirect({
  userId,
  materialIds,
  domain,
  targetLevel,
  focusTopic,
  sessionCount = 4,
}: {
  userId: string;
  materialIds: string[];
  domain: LearningDomain;
  targetLevel: "FOUNDATION" | "INTERMEDIATE" | "ADVANCED" | "PRINCIPAL";
  focusTopic?: string | null;
  sessionCount?: number;
}) {
  const safeSessions = Math.min(Math.max(sessionCount || 4, 2), 6);
  const topicClean = (focusTopic ?? "").trim();

  const materials =
    materialIds.length > 0
      ? await prisma.material.findMany({
          where: { userId, id: { in: materialIds }, status: "READY" },
          select: {
            id: true,
            title: true,
            translatedTitle: true,
            indonesianSummary: true,
            structuredNotes: true,
          },
        })
      : [];

  let webResearchText = "";
  let webCitations: WebCitation[] = [];
  if (topicClean) {
    try {
      const research = await geminiWebSearch({
        prompt: `Carikan materi belajar terbaik, konsep inti terbaru, praktik industri, dan ide tools/proyek nyata untuk mempelajari topik "${topicClean}" pada level ${targetLevel}. Fokus pada penerapan praktis yang berguna untuk pekerjaan maupun membuat produk/usaha.`,
        model: getPrimaryModel(),
        thinkingLevel: "low",
      });
      webResearchText = research.text.slice(0, 6000);
      webCitations = research.citations.slice(0, 6);
    } catch {
      webResearchText = "";
      webCitations = [];
    }
  }

  const materialContextParts: string[] = [];
  if (webResearchText) {
    materialContextParts.push(
      `### Hasil Riset Web Terkini untuk "${topicClean}"\n${webResearchText}`
    );
  }
  if (materials.length > 0) {
    materialContextParts.push(
      materials
        .map(
          (m) =>
            `### ${m.translatedTitle || m.title}\nRingkasan:\n${(m.indonesianSummary ?? "").slice(0, 2200)}`
        )
        .join("\n\n")
    );
  }

  const materialContext =
    materialContextParts.length > 0
      ? materialContextParts.join("\n\n")
      : "Susun tutorial komprehensif berdasarkan praktik industri dan standar rekayasa perangkat lunak terkini.";

  const systemInstruction =
    "Anda adalah Kurator Pendidikan, Praktisi Industri, dan Mentor Proyek di NEXUS-EDU. " +
    "Tugas Anda menyusun KURSUS TUTORIAL BERTAHAP berbahasa Indonesia yang mudah dipahami (termasuk jika dibaca di HP) sekaligus berbobot untuk karir dan usaha. " +
    "Setiap sesi harus berisi tutorial lengkap dengan penjelasan konsep, analogi jelas, langkah praktis, dan contoh kode/perintah nyata. " +
    "Di akhir setiap sesi sertakan kuis pilihan ganda untuk menguji pemahaman. " +
    "Di akhir kursus, rancang 1 PROYEK PEMBUATAN TOOLS / PRODUK NYATA yang baru, bermanfaat, dan berbobot untuk portofolio kerja atau layanan usaha (hindari proyek klise seperti to-do list atau kalkulator sederhana).";

  const prompt = `
Susun kursus tutorial lengkap dengan tepat ${safeSessions} Sesi Pembelajaran + 1 Proyek Pembuatan Tools Nyata di GitHub:
- Topik yang Dicari User: ${topicClean || domain}
- Domain: ${domain}
- Level Target: ${targetLevel}

Sumber Materi & Riset Internet:
${materialContext}

Aturan Wajib:
1. Buat tepat ${safeSessions} item pada \`sessions\`, berurutan dari dasar menuju implementasi (\`session_number\` 1..${safeSessions}).
2. Di setiap sesi:
   - \`tutorial_markdown\`: Tulis materi tutorial LENGKAP dan mudah diikuti dalam Bahasa Indonesia (minimal 350–550 kata per sesi, gunakan subjudul ## / ###, bullet list ringkas agar nyaman dibaca di HP, dan contoh kode/command nyata).
   - \`quiz\`: Buat tepat 4 soal PILIHAN GANDA yang menguji pemahaman isi sesi tersebut. Setiap soal harus punya 4 \`options\` (tanpa prefix A/B/C/D), \`correct_index\` (0..3), dan \`explanation\` pembahasan yang jelas.
3. \`capstone_project\`: Rancang 1 proyek pembuatan **Tools / Aplikasi Utilitas Nyata** yang berguna dan layak dipamerkan di GitHub untuk melamar kerja atau ditawarkan sebagai jasa/produk usaha.
   - Jelaskan di \`problem_statement\`: tujuan tools, fitur inti yang harus dibangun, dan **saran struktur folder/file** yang jelas.
   - Jelaskan di \`real_world_context\`: manfaat nyata tools ini di dunia kerja atau peluang usaha.
   - Pastikan \`grading_rubric.passing_score = 80\` dan total \`max_points\` = 100.
`;

  const generated = await geminiStructured<GeneratedCourseOutput>({
    prompt,
    systemInstruction,
    schema: COURSE_SCHEMA,
    model: getCodingModel(),
    thinkingLevel: "low",
  });

  const citationsNote =
    webCitations.length > 0
      ? `\n\nSumber Referensi Web:\n${webCitations
          .map((c) => `- ${c.title}: ${c.url}`)
          .join("\n")}`
      : "";

  const syllabusId = `syl_${crypto.randomBytes(10).toString("hex")}`;
  const modulesPayload: CourseSessionModule[] = generated.sessions.map((s, idx) => ({
    sessionNumber: s.session_number || idx + 1,
    title: s.title,
    estimatedMinutes: s.estimated_minutes || 45,
    objectives: s.objectives ?? [],
    tutorialMarkdown: s.tutorial_markdown,
    keyTakeaways: s.key_takeaways ?? [],
    quiz: (s.quiz ?? []).map((q, qIdx) => ({
      id: `q_${idx + 1}_${qIdx + 1}`,
      question: q.question,
      options: q.options.slice(0, 4),
      correctIndex: Math.min(Math.max(Number(q.correct_index ?? 0), 0), 3),
      explanation: q.explanation,
    })),
    userAnswers: [],
    completed: false,
  }));

  const taskId = `tsk_${crypto.randomBytes(10).toString("hex")}`;
  const cap = generated.capstone_project;

  await prisma.$transaction([
    prisma.syllabus.create({
      data: {
        id: syllabusId,
        userId,
        title: generated.title,
        domain,
        targetLevel,
        description: `${generated.description}${citationsNote}`,
        materialIds: materials.map((m) => m.id),
        modules: modulesPayload as unknown as never,
        isActive: true,
      },
    }),
    prisma.task.create({
      data: {
        id: taskId,
        userId,
        syllabusId,
        title: cap.title,
        domain,
        taskType: "CAPSTONE",
        difficulty: cap.difficulty || targetLevel,
        estimatedMinutes: cap.estimated_minutes || 180,
        problemStatement: cap.problem_statement,
        realWorldContext: cap.real_world_context,
        technicalConstraints: cap.technical_constraints ?? [],
        acceptanceCriteria: cap.acceptance_criteria as unknown as never,
        gradingRubric: cap.grading_rubric as unknown as never,
        status: "BACKLOG",
      },
    }),
  ]);

  return {
    syllabus_id: syllabusId,
    title: generated.title,
    sessions_count: modulesPayload.length,
    tasks_created: [{ id: taskId, title: cap.title, task_type: "CAPSTONE" }],
  };
}

// -----------------------------------------------------------------------------
// 4. Radar Tren Dunia, Pekerjaan & Keahlian 1–5 Tahun ke Depan (Live Web Search)
// -----------------------------------------------------------------------------

export interface GlobalJobForecast {
  role_title: string;
  industry_sector: string;
  horizon: "YEARS_1_2" | "YEARS_3_4" | "YEARS_5_PLUS";
  demand_trend: "NAIK_TAJAM" | "TUMBUH_STABIL" | "BERUBAH_PERAN";
  why_needed: string;
  core_skills_needed: string[];
}

export interface GlobalMacroReport {
  world_overview: string;
  key_global_shifts: string[];
  in_demand_jobs: GlobalJobForecast[];
  shrinking_or_automated_roles: Array<{
    role_title: string;
    reason: string;
    transition_to: string;
  }>;
  citations: WebCitation[];
}

interface RadarPredictionPayload {
  world_overview: string;
  key_global_shifts: string[];
  in_demand_jobs: GlobalJobForecast[];
  shrinking_or_automated_roles: Array<{
    role_title: string;
    reason: string;
    transition_to: string;
  }>;
  skill_forecasts: Array<{
    horizon: "YEARS_1_2" | "YEARS_3_4" | "YEARS_5_PLUS";
    quadrant: "HIGH_LEVERAGE" | "COMMODITIZED" | "HUMAN_MOAT";
    skill_name: string;
    domain: LearningDomain;
    rationale: string;
    confidence_score: number;
    signal_sources: Array<{ source: string; title: string; url: string }>;
  }>;
}

const RADAR_SCHEMA = {
  type: "object",
  properties: {
    world_overview: { type: "string" },
    key_global_shifts: { type: "array", items: { type: "string" } },
    in_demand_jobs: {
      type: "array",
      items: {
        type: "object",
        properties: {
          role_title: { type: "string" },
          industry_sector: { type: "string" },
          horizon: {
            type: "string",
            enum: ["YEARS_1_2", "YEARS_3_4", "YEARS_5_PLUS"],
          },
          demand_trend: {
            type: "string",
            enum: ["NAIK_TAJAM", "TUMBUH_STABIL", "BERUBAH_PERAN"],
          },
          why_needed: { type: "string" },
          core_skills_needed: { type: "array", items: { type: "string" } },
        },
        required: [
          "role_title",
          "industry_sector",
          "horizon",
          "demand_trend",
          "why_needed",
          "core_skills_needed",
        ],
      },
    },
    shrinking_or_automated_roles: {
      type: "array",
      items: {
        type: "object",
        properties: {
          role_title: { type: "string" },
          reason: { type: "string" },
          transition_to: { type: "string" },
        },
        required: ["role_title", "reason", "transition_to"],
      },
    },
    skill_forecasts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          horizon: {
            type: "string",
            enum: ["YEARS_1_2", "YEARS_3_4", "YEARS_5_PLUS"],
          },
          quadrant: {
            type: "string",
            enum: ["HIGH_LEVERAGE", "COMMODITIZED", "HUMAN_MOAT"],
          },
          skill_name: { type: "string" },
          domain: {
            type: "string",
            enum: ["SOFTWARE_AI", "FOREIGN_LANG", "CREATIVE_DIR"],
          },
          rationale: { type: "string" },
          confidence_score: { type: "number" },
          signal_sources: {
            type: "array",
            items: {
              type: "object",
              properties: {
                source: { type: "string" },
                title: { type: "string" },
                url: { type: "string" },
              },
              required: ["source", "title", "url"],
            },
          },
        },
        required: [
          "horizon",
          "quadrant",
          "skill_name",
          "domain",
          "rationale",
          "confidence_score",
          "signal_sources",
        ],
      },
    },
  },
  required: [
    "world_overview",
    "key_global_shifts",
    "in_demand_jobs",
    "shrinking_or_automated_roles",
    "skill_forecasts",
  ],
};

export const MACRO_REPORT_SKILL_MARKER = "__MACRO_WORLD_REPORT__";

export async function predictGlobalTrendsDirect({
  userId,
}: {
  userId: string;
}) {
  const currentYear = new Date().getFullYear();

  const webResearch = await geminiWebSearch({
    prompt: `
Lakukan riset web terkini (tahun ${currentYear} hingga ${currentYear + 5}) lintas industri global (tidak terbatas pada IT saja, mencakup Teknologi/AI, Bisnis & Manajemen, Kesehatan, Energi Hijau/Keberlanjutan, Keuangan, Manufaktur/Robotik, dan Ekonomi Kreatif):
1. Bagaimana perkembangan dunia & pasar kerja global saat ini (laporan World Economic Forum Future of Jobs, LinkedIn Jobs on the Rise, tren AI & otomasi, transisi energi, dan perubahan ekonomi digital)?
2. Pekerjaan/profesi apa saja yang diproyeksikan PALING DIBUTUHKAN dalam 1–5 tahun ke depan, dan pekerjaan apa yang menyusut atau berubah perannya?
3. Keahlian (hard skills & human skills) apa yang paling dibutuhkan 1–2 tahun, 3–4 tahun, dan 5+ tahun ke depan?
Sertakan fakta, angka/proyeksi bila ada, dan sumber URL yang valid.
`,
    model: getPrimaryModel(),
  });

  const systemInstruction =
    "Anda adalah Analis Tren Pasar Kerja Global & Strategi Masa Depan di NEXUS-EDU. " +
    "Fokus Anda adalah memetakan PERKEMBANGAN DUNIA NYATA lintas industri (umum: Teknologi & AI, Bisnis, Keuangan, Energi & Keberlanjutan, Kesehatan, Kreatif, Operasional), " +
    "PEKERJAAN yang paling dibutuhkan 1–5 tahun ke depan, serta KEAHLIAN yang dibutuhkan untuk menghadapi masa depan tersebut — BUKAN menilai skill pribadi user. " +
    "Gunakan data riset internet yang diberikan beserta URL rujukannya secara akurat dalam Bahasa Indonesia yang jernih, objektif, dan mudah dipahami.";

  const prompt = `
Hasil Riset Internet Terkini (${currentYear}):
${webResearch.text}

Sumber Web & Sitasi Nyata:
${JSON.stringify(webResearch.citations)}

Susun laporan intelijen tren global dalam JSON terstruktur:
1. \`world_overview\`: Ringkasan naratif (2–3 paragraf Bahasa Indonesia) tentang kondisi perkembangan dunia dan ekonomi kerja saat ini.
2. \`key_global_shifts\`: 5–6 pergeseran besar dunia saat ini lintas industri.
3. \`in_demand_jobs\`: 6–9 perkiraan pekerjaan/profesi yang dibutuhkan 1–5 tahun ke depan lintas industri (mencakup horison 1-2 th, 3-4 th, 5+ th).
4. \`shrinking_or_automated_roles\`: 3–4 contoh pekerjaan/peran rutin yang menyusut atau berubah karena otomasi/AI, beserta arah transisi kariernya.
5. \`skill_forecasts\`: 9–12 keahlian masa depan yang mencakup ketiga horison (\`YEARS_1_2\`, \`YEARS_3_4\`, \`YEARS_5_PLUS\`) dan ketiga kuadran:
   - \`HIGH_LEVERAGE\`: keahlian bernilai tinggi & paling dicari pasar kerja masa depan
   - \`COMMODITIZED\`: keahlian rutin yang nilainya tergerus otomasi/AI
   - \`HUMAN_MOAT\`: keahlian khas manusia (strategi, empati, kepemimpinan, kreativitas, etika, pengambilan keputusan kompleks)
   Pada \`signal_sources\`, gunakan URL nyata dari daftar sitasi web di atas bila relevan.
`;

  const parsed = await geminiStructured<RadarPredictionPayload>({
    prompt,
    systemInstruction,
    schema: RADAR_SCHEMA,
    model: getCodingModel(),
  });

  const batchId = `rad_${crypto.randomBytes(8).toString("hex")}`;

  const macroReport: GlobalMacroReport = {
    world_overview: parsed.world_overview,
    key_global_shifts: parsed.key_global_shifts,
    in_demand_jobs: parsed.in_demand_jobs,
    shrinking_or_automated_roles: parsed.shrinking_or_automated_roles,
    citations: webResearch.citations.slice(0, 12),
  };

  await prisma.$transaction([
    // Store macro world & job report in a marker record for zero-migration persistence
    prisma.skillForecast.create({
      data: {
        userId,
        generatedBatchId: batchId,
        horizon: "YEARS_1_2",
        quadrant: "HIGH_LEVERAGE",
        skillName: MACRO_REPORT_SKILL_MARKER,
        domain: "SOFTWARE_AI",
        rationale: parsed.world_overview,
        signalSources: macroReport as unknown as never,
        confidenceScore: 1.0,
        injectedToBacklog: false,
      },
    }),
    ...parsed.skill_forecasts.map((f) =>
      prisma.skillForecast.create({
        data: {
          userId,
          generatedBatchId: batchId,
          horizon: f.horizon,
          quadrant: f.quadrant,
          skillName: f.skill_name,
          domain: f.domain,
          rationale: f.rationale,
          signalSources: (f.signal_sources.length > 0
            ? f.signal_sources
            : webResearch.citations.slice(0, 2).map((c) => ({
                source: "Web",
                title: c.title,
                url: c.url,
              }))) as unknown as never,
          confidenceScore: Math.min(Math.max(Number(f.confidence_score ?? 0.85), 0.1), 1.0),
          injectedToBacklog: false,
        },
      })
    ),
  ]);

  return {
    batch_id: batchId,
    signals_collected: webResearch.citations.length,
    forecast_count: parsed.skill_forecasts.length,
    jobs_count: parsed.in_demand_jobs.length,
  };
}

// -----------------------------------------------------------------------------
// 5. Serverless GitHub Public Repo Auto-Grader -> Portfolio Publisher
// -----------------------------------------------------------------------------

const CODE_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".sql",
  ".prisma",
  ".sh",
  ".yml",
  ".yaml",
  ".md",
];

const PRIORITY_FILENAMES = [
  "readme.md",
  "package.json",
  "pyproject.toml",
  "requirements.txt",
  "go.mod",
  "cargo.toml",
  "dockerfile",
  "main.py",
  "index.ts",
  "index.js",
];

const SKIP_PATH_FRAGMENTS = [
  "node_modules/",
  ".next/",
  "dist/",
  "build/",
  "__pycache__/",
  ".git/",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
];

function parseGitHubOwnerRepo(repoUrl: string): { owner: string; repo: string } {
  let parsed: URL;
  try {
    parsed = new URL(repoUrl.trim());
  } catch {
    throw new Error("Format URL GitHub tidak valid.");
  }

  if (!parsed.hostname.toLowerCase().includes("github.com")) {
    throw new Error("URL harus mengarah ke github.com (contoh: https://github.com/username/repo).");
  }

  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts.length < 2) {
    throw new Error("URL repo harus lengkap: https://github.com/username/nama-repo");
  }

  return {
    owner: parts[0],
    repo: parts[1].replace(/\.git$/i, ""),
  };
}

async function fetchGitHubPublicSnapshot(repoUrl: string) {
  const { owner, repo } = parseGitHubOwnerRepo(repoUrl);
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "NEXUS-EDU-AutoGrader/1.0",
  };
  const ghToken = (process.env.GITHUB_TOKEN ?? "").trim();
  if (ghToken) {
    headers.Authorization = `Bearer ${ghToken}`;
  }

  const metaRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (metaRes.status === 404) {
    throw new Error(
      `Repositori ${owner}/${repo} tidak ditemukan atau masih bersifat Private. Pastikan repo disetel ke Public.`
    );
  }
  if (!metaRes.ok) {
    throw new Error(`Gagal mengakses GitHub API (HTTP ${metaRes.status}).`);
  }

  const meta = (await metaRes.json()) as {
    default_branch?: string;
    description?: string;
  };
  const defaultBranch = meta.default_branch || "main";

  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
    { headers, signal: AbortSignal.timeout(15_000), cache: "no-store" }
  );
  if (!treeRes.ok) {
    throw new Error(
      `Gagal membaca struktur file repo ${owner}/${repo} (branch ${defaultBranch}). Pastikan repo sudah berisi commit.`
    );
  }

  const treeJson = (await treeRes.json()) as {
    tree?: Array<{ path?: string; type?: string; size?: number }>;
  };

  const blobs = (treeJson.tree ?? []).filter((item) => {
    const p = (item.path ?? "").toLowerCase();
    return (
      item.type === "blob" &&
      p &&
      !SKIP_PATH_FRAGMENTS.some((skip) => p.includes(skip))
    );
  });

  const allPaths = blobs.map((b) => b.path!);

  const ranked = blobs
    .filter((b) => {
      const p = b.path!.toLowerCase();
      return CODE_EXTENSIONS.some((ext) => p.endsWith(ext)) && (b.size ?? 0) < 90_000;
    })
    .sort((a, b) => {
      const pa = a.path!.toLowerCase();
      const pb = b.path!.toLowerCase();
      const aPrio = PRIORITY_FILENAMES.some((fn) => pa.endsWith(fn)) ? 0 : 1;
      const bPrio = PRIORITY_FILENAMES.some((fn) => pb.endsWith(fn)) ? 0 : 1;
      if (aPrio !== bPrio) return aPrio - bPrio;
      return (a.size ?? 0) - (b.size ?? 0);
    })
    .slice(0, 10);

  // Fetch selected files in parallel for speed
  const fetchedFiles = await Promise.all(
    ranked.map(async (item) => {
      const filePath = item.path!;
      try {
        const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(defaultBranch)}/${filePath}`;
        const fRes = await fetch(rawUrl, {
          signal: AbortSignal.timeout(12_000),
          cache: "no-store",
        });
        if (!fRes.ok) return null;
        const text = await fRes.text();
        return {
          path: filePath,
          content: text.slice(0, 4500),
        };
      } catch {
        return null;
      }
    })
  );

  const analyzedFiles = fetchedFiles.filter(
    (f): f is { path: string; content: string } => Boolean(f && f.content.trim())
  );

  if (analyzedFiles.length === 0) {
    throw new Error(
      `Repositori ${owner}/${repo} belum memiliki file kode atau README yang bisa diperiksa.`
    );
  }

  return {
    repoFullName: `${owner}/${repo}`,
    defaultBranch,
    fileCount: allPaths.length,
    treePaths: allPaths.slice(0, 60),
    analyzedFiles,
  };
}

interface GradingOutput {
  score: number;
  passed: boolean;
  summary: string;
  strengths: string[];
  flaws: string[];
  security_and_optimization_tips: string[];
  rubric_breakdown: Array<{
    dimension: string;
    score: number;
    max_points: number;
    comment: string;
  }>;
  revision_steps: Array<{
    priority: string;
    step: string;
    file_or_section: string;
  }>;
  portfolio_subtitle: string;
  portfolio_summary_markdown: string;
  portfolio_architecture_notes: string;
  tech_stack: string[];
  problem_solved: string;
  key_metrics: string[];
  mentor_quote: string;
}

const GRADING_SCHEMA = {
  type: "object",
  properties: {
    score: { type: "integer" },
    passed: { type: "boolean" },
    summary: { type: "string" },
    strengths: { type: "array", items: { type: "string" } },
    flaws: { type: "array", items: { type: "string" } },
    security_and_optimization_tips: {
      type: "array",
      items: { type: "string" },
    },
    rubric_breakdown: {
      type: "array",
      items: {
        type: "object",
        properties: {
          dimension: { type: "string" },
          score: { type: "integer" },
          max_points: { type: "integer" },
          comment: { type: "string" },
        },
        required: ["dimension", "score", "max_points", "comment"],
      },
    },
    revision_steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          priority: { type: "string" },
          step: { type: "string" },
          file_or_section: { type: "string" },
        },
        required: ["priority", "step", "file_or_section"],
      },
    },
    portfolio_subtitle: { type: "string" },
    portfolio_summary_markdown: { type: "string" },
    portfolio_architecture_notes: { type: "string" },
    tech_stack: { type: "array", items: { type: "string" } },
    problem_solved: { type: "string" },
    key_metrics: { type: "array", items: { type: "string" } },
    mentor_quote: { type: "string" },
  },
  required: [
    "score",
    "passed",
    "summary",
    "strengths",
    "flaws",
    "security_and_optimization_tips",
    "rubric_breakdown",
    "revision_steps",
    "portfolio_subtitle",
    "portfolio_summary_markdown",
    "portfolio_architecture_notes",
    "tech_stack",
    "problem_solved",
    "key_metrics",
    "mentor_quote",
  ],
};

function slugifyTitle(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
  return `${base || "project"}-${crypto.randomBytes(3).toString("hex")}`;
}

export async function gradeSubmissionDirect({
  submissionId,
}: {
  submissionId: string;
}) {
  const submission = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: { task: true },
  });

  if (!submission) {
    throw new Error("Submission tidak ditemukan.");
  }

  const task = submission.task;

  await prisma.submission.update({
    where: { id: submission.id },
    data: { status: "GRADING", errorMessage: null },
  });

  try {
    let artifactContext = "";
    let repoSnapshotData: Record<string, unknown> | null = null;

    if (submission.submissionType === "GITHUB_REPO") {
      if (!submission.githubRepoUrl) {
        throw new Error("Link repositori GitHub wajib diisi.");
      }
      const snapshot = await fetchGitHubPublicSnapshot(submission.githubRepoUrl);
      repoSnapshotData = {
        repoFullName: snapshot.repoFullName,
        defaultBranch: snapshot.defaultBranch,
        fileCount: snapshot.fileCount,
        analyzedFiles: snapshot.analyzedFiles.map((f) => f.path),
      };
      artifactContext = `
Repositori GitHub: ${snapshot.repoFullName} (branch ${snapshot.defaultBranch}, total ${snapshot.fileCount} file)
Struktur File:
${snapshot.treePaths.join("\n")}

Isi File Kode & Dokumentasi:
${snapshot.analyzedFiles
  .map((f) => `--- FILE: ${f.path} ---\n${f.content}`)
  .join("\n\n")}
`;
    } else {
      artifactContext = `Jawaban / Dokumentasi Karya:\n${submission.contentMarkdown ?? ""}`;
    }

    const systemInstruction =
      "Anda adalah Senior Principal Engineer & Code Auditor di NEXUS-EDU. " +
      "Evaluasi hasil proyek/tools pada repositori GitHub user secara objektif, konstruktif, dan teliti terhadap kriteria proyek. " +
      "Periksa apakah kode benar-benar mengimplementasikan solusi (bukan template kosong/placeholder), kualitas arsitektur, keamanan, dokumentasi README, dan nilai gunanya. " +
      "Beri skor 0-100; lulus jika skor >= 80. Tulis seluruh kritik, saran perbaikan, dan ringkasan portofolio dalam Bahasa Indonesia yang jelas.";

    const prompt = `
Detail Tantangan Proyek:
- Judul: ${task.title}
- Domain: ${task.domain}
- Rumusan Masalah: ${task.problemStatement}
- Konteks Dunia Nyata: ${task.realWorldContext}
- Batasan Teknis: ${JSON.stringify(task.technicalConstraints)}
- Kriteria Penerimaan: ${JSON.stringify(task.acceptanceCriteria)}
- Rubrik Penilaian: ${JSON.stringify(task.gradingRubric)}

Karya yang Dikumpulkan:
${artifactContext.slice(0, 32_000)}

Hasilkan evaluasi lengkap beserta ringkasan studi kasus siap-portofolio dalam JSON terstruktur.
`;

    const graded = await geminiStructured<GradingOutput>({
      prompt,
      systemInstruction,
      schema: GRADING_SCHEMA,
      model: getCodingModel(),
      thinkingLevel: "low",
    });

    const finalScore = Math.min(Math.max(Math.round(graded.score), 0), 100);
    const passed = finalScore >= 80;

    // Update SM-2 spaced review schedule
    const nextRep = passed ? task.sm2Repetition + 1 : 0;
    const nextInterval = passed
      ? nextRep === 1
        ? 3
        : nextRep === 2
        ? 7
        : Math.round(task.sm2IntervalDays * task.sm2EaseFactor)
      : 1;
    const nextReviewAt = new Date(Date.now() + nextInterval * 86_400_000);

    await prisma.$transaction(async (tx) => {
      await tx.submission.update({
        where: { id: submission.id },
        data: {
          status: "GRADED",
          score: finalScore,
          passed,
          aiCritique: {
            summary: graded.summary,
            strengths: graded.strengths,
            flaws: graded.flaws,
            securityAndOptimizationTips: graded.security_and_optimization_tips,
            rubricBreakdown: graded.rubric_breakdown,
          },
          revisionSteps: graded.revision_steps,
          repoSnapshot: (repoSnapshotData ?? undefined) as never,
          gradedAt: new Date(),
        },
      });

      await tx.task.update({
        where: { id: task.id },
        data: {
          status: passed ? "PASSED" : "REMEDIAL",
          sm2Repetition: nextRep,
          sm2IntervalDays: nextInterval,
          nextReviewAt,
        },
      });

      if (passed) {
        const existingPortfolio = await tx.portfolioProject.findUnique({
          where: { taskId: task.id },
        });
        const portfolioData = {
          userId: task.userId,
          taskId: task.id,
          submissionId: submission.id,
          title: task.title,
          subtitle: graded.portfolio_subtitle,
          domain: task.domain,
          summaryMarkdown: graded.portfolio_summary_markdown,
          architectureNotes: graded.portfolio_architecture_notes,
          techStack: graded.tech_stack,
          highlights: {
            problemSolved: graded.problem_solved,
            keyMetrics: graded.key_metrics,
            mentorQuote: graded.mentor_quote,
          },
          score: finalScore,
          githubRepoUrl: submission.githubRepoUrl,
          liveDemoUrl: submission.liveDemoUrl,
          isPublished: true,
        };

        if (existingPortfolio) {
          await tx.portfolioProject.update({
            where: { taskId: task.id },
            data: portfolioData,
          });
        } else {
          await tx.portfolioProject.create({
            data: {
              ...portfolioData,
              slug: slugifyTitle(task.title),
              featured: finalScore >= 90,
            },
          });
        }
      }
    });

    return {
      submission_id: submission.id,
      score: finalScore,
      passed,
      published_to_portfolio: passed,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memeriksa repositori GitHub";
    await prisma.submission.update({
      where: { id: submission.id },
      data: { status: "FAILED", errorMessage: message },
    });
    await prisma.task.update({
      where: { id: task.id },
      data: { status: "IN_PROGRESS" },
    });
    throw err;
  }
}
