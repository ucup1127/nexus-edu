import { Suspense } from "react";
import { redirect } from "next/navigation";
import { TasksClient, type ProjectTaskItem } from "@/components/TasksClient";
import { getOwnerIdentityFast } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function TasksPage() {
  const user = await getOwnerIdentityFast();
  if (!user) redirect("/login");

  const [tasks, verifiedCount] = await Promise.all([
    prisma.task.findMany({
      where: { userId: user.id },
      include: {
        submissions: {
          orderBy: { submittedAt: "desc" },
          take: 2,
        },
        portfolioProject: {
          select: { id: true, slug: true, score: true },
        },
      },
      orderBy: [{ createdAt: "desc" }],
    }),
    prisma.portfolioProject.count({
      where: { userId: user.id, isPublished: true },
    }),
  ]);

  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-muted">Memuat proyek &amp; cek GitHub...</div>
      }
    >
      <TasksClient
        initialTasks={tasks as unknown as ProjectTaskItem[]}
        ownerEmail={user.email}
        ownerName={user.name}
        verifiedCount={verifiedCount}
      />
    </Suspense>
  );
}
