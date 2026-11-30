import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LearnClient, type LearnMaterial } from "@/components/LearnClient";
import type { CourseSyllabus } from "@/components/CoursePlayer";
import { getOwnerIdentityFast } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const user = await getOwnerIdentityFast();
  if (!user) redirect("/login");

  const [materials, syllabi] = await Promise.all([
    prisma.material.findMany({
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
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.syllabus.findMany({
      where: { userId: user.id },
      include: {
        tasks: {
          select: {
            id: true,
            title: true,
            taskType: true,
            difficulty: true,
            status: true,
            estimatedMinutes: true,
          },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Memuat halaman belajar...</div>}>
      <LearnClient
        initialMaterials={materials as unknown as LearnMaterial[]}
        initialSyllabi={syllabi as unknown as CourseSyllabus[]}
        ownerEmail={user.email}
        ownerName={user.name}
      />
    </Suspense>
  );
}
