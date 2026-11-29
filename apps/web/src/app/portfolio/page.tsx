import Link from "next/link";
import { ArrowUpRight, Award, ExternalLink, GitBranch } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { DOMAIN_META } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function PublicPortfolioPage() {
  const projects = await prisma.portfolioProject.findMany({
    where: { isPublished: true },
    orderBy: [{ featured: "desc" }, { score: "desc" }, { publishedAt: "desc" }],
  });

  return (
    <div className="min-h-screen bg-obsidian text-parchment">
      <header className="border-b border-rule bg-charcoal">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <div>
            <Link href="/" className="font-serif text-2xl tracking-tight text-parchment">
              NEXUS—EDU
            </Link>
            <p className="font-mono text-[11px] uppercase tracking-widest text-vellum">
              Verified Engineering &amp; Creative Portfolio
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="border border-verdigris/40 bg-verdigris/10 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-verdigris">
              AI-Audited (Score ≥ 80)
            </span>
            <Link
              href="/dashboard"
              className="btn-outline px-3 py-1.5 font-mono text-xs uppercase tracking-wider"
            >
              Owner Console
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-10 border-b border-rule pb-8">
          <p className="font-mono text-xs uppercase tracking-widest text-brass">
            Public Showcase / Case Studies
          </p>
          <h1 className="mt-2 font-serif text-4xl md:text-5xl">
            Selected Works &amp; Verified Proof-of-Skill
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-vellum">
            Every entry below passed automated architecture, rubric, and execution audits conducted by the NEXUS-EDU AI Mentor worker.
          </p>
        </div>

        {projects.length === 0 ? (
          <div className="editorial-card p-12 text-center">
            <Award className="mx-auto h-8 w-8 text-brass" />
            <h2 className="mt-4 font-serif text-2xl">No Verified Case Studies Published Yet</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-vellum">
              Complete a project task in the AI Mentor Console with a score of 80 or above to automatically mint a portfolio case study here.
            </p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {projects.map((proj) => {
              const domain = DOMAIN_META[proj.domain];
              const highlights = (proj.highlights as {
                problemSolved?: string;
                keyMetrics?: string[];
                mentorQuote?: string;
              } | null) ?? {};

              return (
                <article key={proj.id} className="editorial-card flex flex-col justify-between p-7">
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span
                        className={`border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-widest ${domain.accent}`}
                      >
                        {domain.short}
                      </span>
                      <span className="font-mono text-xs text-brass">
                        AUDIT SCORE: {proj.score}/100
                      </span>
                    </div>

                    <h2 className="mt-4 font-serif text-2xl leading-snug text-parchment">
                      {proj.title}
                    </h2>
                    <p className="mt-1 text-sm text-vellum">{proj.subtitle}</p>

                    {highlights.problemSolved && (
                      <div className="mt-5 border-l-2 border-brass/60 pl-4 text-sm leading-relaxed text-vellum">
                        {highlights.problemSolved}
                      </div>
                    )}

                    <div className="mt-5 whitespace-pre-line text-sm leading-relaxed text-parchment/90">
                      {proj.summaryMarkdown}
                    </div>

                    {highlights.keyMetrics && highlights.keyMetrics.length > 0 && (
                      <ul className="mt-5 space-y-1.5 border-t border-rule pt-4">
                        {highlights.keyMetrics.map((metric, idx) => (
                          <li
                            key={idx}
                            className="font-mono text-xs text-verdigris"
                          >
                            + {metric}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="mt-6 border-t border-rule pt-5">
                    <div className="flex flex-wrap gap-1.5">
                      {proj.techStack.map((tech) => (
                        <span
                          key={tech}
                          className="border border-rule bg-obsidian px-2 py-0.5 font-mono text-[11px] text-vellum"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-4">
                      {proj.githubRepoUrl && (
                        <a
                          href={proj.githubRepoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-parchment hover:text-brass"
                        >
                          <GitBranch className="h-3.5 w-3.5" />
                          <span>Repository</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {proj.liveDemoUrl && (
                        <a
                          href={proj.liveDemoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-brass hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Live Demo</span>
                        </a>
                      )}
                      <span className="ml-auto font-mono text-[11px] text-vellum">
                        {new Date(proj.publishedAt).toISOString().slice(0, 10)}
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
