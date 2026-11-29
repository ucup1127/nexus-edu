import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Sparkles,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { DOMAIN_META } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PublicPortfolioPage() {
  const projects = await prisma.portfolioProject.findMany({
    where: { isPublished: true },
    orderBy: [{ featured: "desc" }, { score: "desc" }, { publishedAt: "desc" }],
  });

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-subtle bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-[#4F95FF] text-white shadow-float"
            >
              <Sparkles className="h-5 w-5" />
            </Link>
            <div>
              <Link href="/" className="font-display text-xl font-bold text-ink">
                NEXUS-EDU
              </Link>
              <p className="text-[11px] font-medium text-muted">
                Etalase Portofolio Terverifikasi AI
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-pastel-mintBg px-3 py-1.5 text-xs font-semibold text-pastel-mintText">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Lolos Audit AI (Skor ≥ 80)</span>
            </span>
            <Link
              href="/dashboard"
              className="btn-secondary px-4 py-2 text-xs"
            >
              Dasbor Pemilik
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-brand-tint bg-gradient-to-r from-[#EBF4FF] to-[#F7FAFF] p-7 sm:p-9">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Beranda Utama</span>
          </Link>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-ink sm:text-4xl">
            Portofolio Proyek &amp; Studi Kasus Pilihan
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
            Setiap proyek di bawah ini telah menyelesaikan tantangan nyata dan lulus evaluasi kode/karya otomatis oleh mentor AI NEXUS-EDU.
          </p>
        </div>

        {projects.length === 0 ? (
          <div className="clean-card mt-8 p-12 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
              <Award className="h-7 w-7" />
            </div>
            <h2 className="mt-4 font-display text-xl font-bold text-ink">
              Belum Ada Karya Terpublikasi
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Selesaikan tugas proyek di menu Proyek &amp; Tugas dengan nilai minimal 80/100 untuk menerbitkan studi kasus ke halaman ini secara otomatis.
            </p>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {projects.map((proj) => {
              const domain = DOMAIN_META[proj.domain];
              const highlights =
                (proj.highlights as {
                  problemSolved?: string;
                  keyMetrics?: string[];
                  mentorQuote?: string;
                } | null) ?? {};

              return (
                <article
                  key={proj.id}
                  className="clean-card flex flex-col justify-between p-6 transition-shadow hover:shadow-float"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${domain.badge}`}
                      >
                        {domain.short}
                      </span>
                      <span className="rounded-full bg-brand-soft px-3 py-1 font-mono text-xs font-bold text-brand">
                        Skor Audit: {proj.score}/100
                      </span>
                    </div>

                    <h2 className="mt-4 font-display text-xl font-bold text-ink">
                      {proj.title}
                    </h2>
                    <p className="mt-1 text-sm text-muted">{proj.subtitle}</p>

                    {highlights.problemSolved && (
                      <div className="mt-4 rounded-2xl bg-surfaceSoft p-3.5 text-sm leading-relaxed text-ink">
                        {highlights.problemSolved}
                      </div>
                    )}

                    <div className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted">
                      {proj.summaryMarkdown}
                    </div>

                    {highlights.keyMetrics && highlights.keyMetrics.length > 0 && (
                      <ul className="mt-4 space-y-1.5 border-t border-subtle pt-4">
                        {highlights.keyMetrics.map((metric, idx) => (
                          <li
                            key={idx}
                            className="flex items-center gap-2 text-xs font-medium text-pastel-mintText"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>{metric}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="mt-6 border-t border-subtle pt-4">
                    <div className="flex flex-wrap gap-1.5">
                      {proj.techStack.map((tech) => (
                        <span
                          key={tech}
                          className="rounded-full bg-canvas px-2.5 py-1 text-[11px] font-medium text-muted"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-4">
                      {proj.githubRepoUrl && (
                        <a
                          href={proj.githubRepoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink hover:text-brand"
                        >
                          <GitBranch className="h-3.5 w-3.5" />
                          <span>Repositori</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {proj.liveDemoUrl && (
                        <a
                          href={proj.liveDemoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Demo Langsung</span>
                        </a>
                      )}
                      <span className="ml-auto font-mono text-[11px] text-muted">
                        {new Date(proj.publishedAt).toLocaleDateString("id-ID")}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
