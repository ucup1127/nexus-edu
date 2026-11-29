import Link from "next/link";
import { ArrowUpRight, BookMarked, Cpu, Radar, ShieldCheck } from "lucide-react";
import { getOwnerUser } from "@/lib/auth";

export default async function HomePage() {
  const owner = await getOwnerUser();

  return (
    <div className="min-h-screen bg-obsidian text-parchment">
      <header className="border-b border-rule bg-charcoal">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-2xl tracking-tight">NEXUS—EDU</span>
            <span className="font-mono text-[11px] uppercase tracking-widest text-vellum">
              Archive &amp; Atelier
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/portfolio"
              className="btn-outline px-4 py-2 font-mono text-xs uppercase tracking-wider"
            >
              Public Portfolio
            </Link>
            <Link
              href={owner ? "/dashboard" : "/login"}
              className="btn-brass px-4 py-2 font-mono text-xs uppercase tracking-wider"
            >
              {owner ? "Enter Console" : "Owner Sign-In"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        <div className="border border-rule bg-charcoal p-8 md:p-14">
          <div className="mb-6 inline-flex items-center gap-2 border border-brass/40 bg-brass/10 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-brass">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Hybrid Cloud + Ubuntu Home Server Architecture</span>
          </div>

          <h1 className="max-w-4xl font-serif text-4xl leading-tight text-parchment md:text-6xl">
            Personal AI Mentor, Adaptive SM-2 Scheduler &amp; Future-Skill Career Compass.
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-vellum">
            NEXUS-EDU transforms international research papers, technical books, and live arXiv/GitHub signals into structured Indonesian mental models, portfolio-grade project briefs, automated GitHub code audits, and a verified public showcase.
          </p>

          <div className="mt-10 flex flex-wrap gap-4">
            <Link
              href="/portfolio"
              className="btn-brass inline-flex items-center gap-2 px-6 py-3 font-mono text-xs uppercase tracking-widest"
            >
              <span>Inspect Verified Portfolio</span>
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <Link
              href={owner ? "/dashboard" : "/login"}
              className="btn-outline inline-flex items-center gap-2 px-6 py-3 font-mono text-xs uppercase tracking-widest"
            >
              <span>{owner ? "Open Owner Dashboard" : "Authenticate Owner Session"}</span>
            </Link>
          </div>
        </div>

        <section className="mt-8 grid gap-px border border-rule bg-rule md:grid-cols-3">
          <div className="bg-charcoal p-6">
            <BookMarked className="h-5 w-5 text-brass" />
            <h2 className="mt-4 font-serif text-xl">MinIO + pgvector Synthesis</h2>
            <p className="mt-2 text-sm leading-relaxed text-vellum">
              Self-hosted PDF/e-book ingestion into MinIO with Gemini technical Indonesian translation, mental models, and semantic vector retrieval.
            </p>
          </div>
          <div className="bg-charcoal p-6">
            <Cpu className="h-5 w-5 text-verdigris" />
            <h2 className="mt-4 font-serif text-xl">GitHub Auto-Grader &amp; SM-2</h2>
            <p className="mt-2 text-sm leading-relaxed text-vellum">
              Strict Tech Lead rubric evaluation against live repository trees. Passing tasks (score ≥ 80) auto-publish to the public folio; remedial work triggers SM-2 review.
            </p>
          </div>
          <div className="bg-charcoal p-6">
            <Radar className="h-5 w-5 text-brass" />
            <h2 className="mt-4 font-serif text-xl">1–5 Year Career Radar</h2>
            <p className="mt-2 text-sm leading-relaxed text-vellum">
              Weekly arXiv cs.AI/cs.SE and GitHub Trending signals mapped against your personal SkillGraph across High-Leverage, Commoditized, and Human-Moat quadrants.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
