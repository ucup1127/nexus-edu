import { NextRequest, NextResponse } from "next/server";
import { requireOwnerApi } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { workerGet } from "@/lib/worker";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { user, errorResponse } = await requireOwnerApi();
  if (errorResponse || !user) return errorResponse!;

  const { id } = await context.params;
  const material = await prisma.material.findFirst({
    where: { id, userId: user.id },
  });

  if (!material || !material.minioObjectKey) {
    return NextResponse.json({ error: "MinIO object not found for this material" }, { status: 404 });
  }

  try {
    const presigned = await workerGet<{ url: string; object_key: string }>(
      `/worker/minio/presign?object_key=${encodeURIComponent(material.minioObjectKey)}`
    );
    return NextResponse.json(presigned);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Presign failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
