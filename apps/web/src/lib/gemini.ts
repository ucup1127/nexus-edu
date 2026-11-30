const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta";

function getGeminiApiKey(): string {
  const key = (process.env.GEMINI_API_KEY ?? "").trim();
  if (!key) {
    throw new Error(
      "GEMINI_API_KEY belum dikonfigurasi di environment variables server."
    );
  }
  return key;
}

export function getPrimaryModel(): string {
  return (process.env.GEMINI_PRIMARY_MODEL ?? "gemini-3.8-flash").trim();
}

export function getCodingModel(): string {
  return (process.env.GEMINI_CODING_MODEL ?? "gemini-3.8-flash").trim();
}

export function getEmbeddingModel(): string {
  return (process.env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001").trim();
}

const FALLBACK_MODELS = [
  "gemini-3.8-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-4-argon",
  "gemini-2.5-flash",
];

function buildModelCandidates(preferred: string): string[] {
  const seen = new Set<string>();
  const list: string[] = [];
  for (const m of [preferred, ...FALLBACK_MODELS]) {
    const clean = m.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      list.push(clean);
    }
  }
  return list;
}

export interface WebCitation {
  title: string;
  url: string;
}

interface InteractionOutputBlock {
  type?: string;
  text?: string;
  annotations?: Array<{
    type?: string;
    url?: string;
    title?: string;
  }>;
}

interface InteractionResponse {
  steps?: Array<{
    type?: string;
    content?: InteractionOutputBlock[];
  }>;
  outputs?: InteractionOutputBlock[];
  output_text?: string;
}

function extractInteractionTextAndCitations(data: InteractionResponse): {
  text: string;
  citations: WebCitation[];
} {
  const texts: string[] = [];
  const citations: WebCitation[] = [];
  const seenUrls = new Set<string>();

  const collectBlocks = (blocks?: InteractionOutputBlock[]) => {
    if (!Array.isArray(blocks)) return;
    for (const block of blocks) {
      if (block.text) texts.push(block.text);
      if (Array.isArray(block.annotations)) {
        for (const ann of block.annotations) {
          if (ann.url && !seenUrls.has(ann.url)) {
            seenUrls.add(ann.url);
            citations.push({
              title: (ann.title || ann.url).trim(),
              url: ann.url.trim(),
            });
          }
        }
      }
    }
  };

  if (Array.isArray(data.steps)) {
    for (const step of data.steps) {
      if (step.type === "model_output" || !step.type) {
        collectBlocks(step.content);
      }
    }
  }
  collectBlocks(data.outputs);

  const combined =
    texts.join("\n").trim() || (data.output_text ?? "").trim();
  return { text: combined, citations };
}

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  return trimmed;
}

class GeminiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function callInteractionsSingle(
  payload: Record<string, unknown>,
  timeoutMs = 90_000
): Promise<InteractionResponse> {
  const apiKey = getGeminiApiKey();
  const res = await fetch(`${GEMINI_API_BASE}/interactions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
      "Api-Revision": "2026-05-20",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new GeminiHttpError(
      res.status,
      `Gemini API error (${res.status}): ${errText.slice(0, 350)}`
    );
  }

  return (await res.json()) as InteractionResponse;
}

async function callInteractionsWithFallback(
  preferredModel: string,
  basePayload: Record<string, unknown>,
  timeoutMs = 90_000
): Promise<InteractionResponse> {
  const candidates = buildModelCandidates(preferredModel);
  let lastError: unknown = null;

  for (const modelName of candidates) {
    try {
      const payloadToSend = { ...basePayload, model: modelName };
      if (modelName.startsWith("gemini-2.") && "generation_config" in payloadToSend) {
        delete payloadToSend.generation_config;
      }
      return await callInteractionsSingle(payloadToSend, timeoutMs);
    } catch (err) {
      lastError = err;
      const isRetryableQuotaOrModel =
        err instanceof GeminiHttpError &&
        (err.status === 429 || err.status === 404 || err.status === 503);
      if (!isRetryableQuotaOrModel) {
        throw err;
      }
      // Continue to next lighter/available model
    }
  }

  if (lastError instanceof GeminiHttpError && lastError.status === 429) {
    throw new Error(
      "Kuota Gemini API sedang habis (429 Too Many Requests) di semua model cadangan. Periksa limit/billing di Google AI Studio (https://ai.dev/rate-limit) atau tunggu beberapa saat lalu coba lagi."
    );
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gagal memanggil Gemini API.");
}

export type ThinkingLevel = "low" | "medium" | "high";

export async function geminiStructured<T>({
  prompt,
  systemInstruction,
  schema,
  model,
  inlinePdfBase64,
  thinkingLevel = "low",
}: {
  prompt: string;
  systemInstruction?: string;
  schema: Record<string, unknown>;
  model?: string;
  inlinePdfBase64?: string;
  thinkingLevel?: ThinkingLevel;
}): Promise<T> {
  const chosenModel = model ?? getCodingModel();

  const input: unknown = inlinePdfBase64
    ? [
        { type: "text", text: prompt },
        {
          type: "document",
          data: inlinePdfBase64,
          mime_type: "application/pdf",
        },
      ]
    : prompt;

  const data = await callInteractionsWithFallback(chosenModel, {
    input,
    ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
    generation_config: {
      thinking_level: thinkingLevel,
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema,
    },
  });

  const { text } = extractInteractionTextAndCitations(data);
  if (!text) {
    throw new Error("Gemini mengembalikan respons kosong.");
  }

  return JSON.parse(stripJsonFence(text)) as T;
}

export async function geminiWebSearch({
  prompt,
  systemInstruction,
  model,
  thinkingLevel = "low",
}: {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  thinkingLevel?: ThinkingLevel;
}): Promise<{ text: string; citations: WebCitation[] }> {
  const chosenModel = model ?? getPrimaryModel();
  const data = await callInteractionsWithFallback(chosenModel, {
    input: prompt,
    ...(systemInstruction ? { system_instruction: systemInstruction } : {}),
    generation_config: {
      thinking_level: thinkingLevel,
    },
    tools: [{ type: "google_search" }],
  });

  const result = extractInteractionTextAndCitations(data);
  if (!result.text) {
    throw new Error("Pencarian web Gemini tidak menghasilkan ringkasan.");
  }
  return result;
}

export async function geminiEmbedTexts(
  texts: string[],
  dimensions = 768
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const apiKey = getGeminiApiKey();
  const modelName = getEmbeddingModel();

  const vectors: number[][] = [];
  const batchSize = 20;

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const res = await fetch(
      `${GEMINI_API_BASE}/models/${modelName}:batchEmbedContents`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          requests: batch.map((t) => ({
            model: `models/${modelName}`,
            content: { parts: [{ text: t }] },
            outputDimensionality: dimensions,
          })),
        }),
        signal: AbortSignal.timeout(45_000),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gemini embedding error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const json = (await res.json()) as {
      embeddings?: Array<{ values?: number[] }>;
    };
    for (const item of json.embeddings ?? []) {
      if (Array.isArray(item.values)) {
        vectors.push(item.values);
      }
    }
  }

  return vectors;
}
