import { LearningDomain, MaterialSourceType } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { ingestMaterialDirect } from "@/lib/ai-services";
import { requireOwnerApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { workerPost, workerUploadToMinio } from "@/lib/worker";

export async function GET() {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  const materials = await prisma.material.findMany({
    where: { userId: user.id },
    select: {
      id: true,
      title: true,
      translatedTitle: true,
      domain: true,
      sourceType: true,
      status: true,
      minioObjectKey: true,
      sourceUrl: true,
      indonesianSummary: true,
      chunkCount: true,
      structuredNotes: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ materials });
}

function shouldTryExternalWorker(): boolean {
  const raw = (process.env.WORKER_BASE_URL ?? "").trim();
  if (!raw) return false;
  // On Vercel/production, localhost worker cannot be reached
  if (process.env.VERCEL && /localhost|127\.0\.0\.1/i.test(raw)) {
    return false;
  }
  return true;
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  try {
    const contentType = req.headers.get("content-type") ?? "";
    let title = "";
    let domain: LearningDomain = LearningDomain.SOFTWARE_AI;
    let sourceType: MaterialSourceType = MaterialSourceType.PDF;
    let originalLanguage = "en";
    let sourceUrl: string | null = null;
    let minioObjectKey: string | null = null;
    let fileName: string | null = null;
    let fileSizeBytes: number | null = null;
    let fileBuffer: Buffer | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file") as File | null;
      title = String(form.get("title") ?? file?.name ?? "Untitled Material").trim();
      domain =
        (String(form.get("domain") ?? "SOFTWARE_AI") as LearningDomain) ||
        LearningDomain.SOFTWARE_AI;
      sourceType =
        (String(form.get("sourceType") ?? "PDF") as MaterialSourceType) ||
        MaterialSourceType.PDF;
      originalLanguage = String(form.get("originalLanguage") ?? "en");

      if (!file) {
        return NextResponse.json(
          { error: "File is required for multipart upload" },
          { status: 400 }
        );
      }

      fileName = file.name;
      fileSizeBytes = file.size;
      fileBuffer = Buffer.from(await file.arrayBuffer());

      if (shouldTryExternalWorker()) {
        try {
          const uploaded = await workerUploadToMinio(file, user.id);
          minioObjectKey = uploaded.object_key;
          fileSizeBytes = uploaded.size_bytes;
        } catch {
          minioObjectKey = null;
        }
      }
    } else {
      const body = await req.json();
      title = String(body.title ?? body.sourceUrl ?? "Untitled Article").trim();
      domain = (body.domain as LearningDomain) ?? LearningDomain.SOFTWARE_AI;
      sourceType = (body.sourceType as MaterialSourceType) ?? MaterialSourceType.URL;
      originalLanguage = String(body.originalLanguage ?? "en");
      sourceUrl = body.sourceUrl ? String(body.sourceUrl).trim() : null;

      if (!sourceUrl) {
        return NextResponse.json({ error: "sourceUrl is required" }, { status: 400 });
      }
    }

    const material = await prisma.material.create({
      data: {
        userId: user.id,
        title,
        domain,
        sourceType,
        originalLanguage,
        minioObjectKey,
        fileName,
        fileSizeBytes,
        sourceUrl,
        status: "PENDING",
      },
    });

    let ingestResult: {
      material_id: string;
      status: string;
      translated_title: string;
      chunk_count: number;
    } | null = null;

    // Try external Python worker only if configured & reachable; otherwise run serverless Gemini ingestion
    if (shouldTryExternalWorker() && (!fileBuffer || minioObjectKey)) {
      try {
        ingestResult = await workerPost<{
          material_id: string;
          status: string;
          translated_title: string;
          chunk_count: number;
        }>("/worker/ingest", {
          material_id: material.id,
          user_id: user.id,
          source_type: material.sourceType,
          domain: material.domain,
          minio_object_key: material.minioObjectKey,
          source_url: material.sourceUrl,
          original_language: material.originalLanguage,
        });
      } catch {
        ingestResult = null;
      }
    }

    if (!ingestResult) {
      ingestResult = await ingestMaterialDirect({
        materialId: material.id,
        title,
        domain,
        sourceType,
        originalLanguage,
        sourceUrl,
        fileBuffer,
        fileName,
      });
    }

    const updated = await prisma.material.findUnique({ where: { id: material.id } });
    return NextResponse.json({ material: updated, ingestResult }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to ingest material";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
