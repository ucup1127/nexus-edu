import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LearnClient } from "@/components/LearnClient";
import type { CourseSyllabus } from "@/components/CoursePlayer";
import { getOwnerIdentityFast } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function LearnPage() {
  const user = await getOwnerIdentityFast();
  if (!user) redirect("/login");

  const [syllabi, verifiedCount] = await Promise.all([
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
    prisma.portfolioProject.count({
      where: { userId: user.id, isPublished: true },
    }),
  ]);

  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted">Memuat ruang belajar...</div>
      }
    >
      <LearnClient
        initialSyllabi={syllabi as unknown as CourseSyllabus[]}
        ownerEmail={user.email}
        ownerName={user.name}
        verifiedCount={verifiedCount}
      />
    </Suspense>
  );
}
