const WORKER_BASE_URL = (process.env.WORKER_BASE_URL ?? "http://localhost:8000").replace(/\/$/, "");
const WORKER_API_SECRET = process.env.WORKER_API_SECRET ?? "";

function workerHeaders(extra?: Record<string, string>): HeadersInit {
  return {
    "X-Worker-Secret": WORKER_API_SECRET,
    ...extra,
  };
}

export async function workerPost<TResponse>(
  path: string,
  body: unknown,
  timeoutMs = 120_000
): Promise<TResponse> {
  const res = await fetch(`${WORKER_BASE_URL}${path}`, {
    method: "POST",
    headers: workerHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Worker error (${res.status}) on ${path}: ${text}`);
  }
  return (await res.json()) as TResponse;
}

export async function workerGet<TResponse>(
  path: string,
  timeoutMs = 30_000
): Promise<TResponse> {
  const res = await fetch(`${WORKER_BASE_URL}${path}`, {
    method: "GET",
    headers: workerHeaders(),
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Worker error (${res.status}) on ${path}: ${text}`);
  }
  return (await res.json()) as TResponse;
}

export async function workerUploadToMinio(file: File, userId: string): Promise<{
  bucket: string;
  object_key: string;
  size_bytes: number;
}> {
  const form = new FormData();
  form.append("file", file);
  form.append("user_id", userId);

  const res = await fetch(`${WORKER_BASE_URL}/worker/minio/upload`, {
    method: "POST",
    headers: workerHeaders(),
    body: form,
    signal: AbortSignal.timeout(120_000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`MinIO upload failed (${res.status}): ${text}`);
  }
  return res.json();
}
