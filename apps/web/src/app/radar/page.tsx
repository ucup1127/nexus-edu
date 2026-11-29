"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Plus, Radar, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { DOMAIN_META } from "@/lib/utils";

type Forecast = {
  id: string;
  horizon: "YEARS_1_2" | "YEARS_3_4" | "YEARS_5_PLUS";
  quadrant: "HIGH_LEVERAGE" | "COMMODITIZED" | "HUMAN_MOAT";
  skillName: string;
  domain: keyof typeof DOMAIN_META;
  rationale: string;
  confidenceScore: number;
  injectedToBacklog: boolean;
  signalSources: Array<{ source: string; title: string; url: string }>;
};

type SkillNode = {
  id: string;
  name: string;
  domain: keyof typeof DOMAIN_META;
  category: string;
  proficiency: number;
  quadrantTag: string;
};

const HORIZONS: Array<{ key: Forecast["horizon"]; label: string }> = [
  { key: "YEARS_1_2", label: "Horizon 1–2 Years" },
  { key: "YEARS_3_4", label: "Horizon 3–4 Years" },
  { key: "YEARS_5_PLUS", label: "Horizon 5+ Years" },
];

const QUADRANTS: Array<{
  key: Forecast["quadrant"];
  title: string;
  color: string;
}> = [
  { key: "HIGH_LEVERAGE", title: "1. High-Leverage / Complementary", color: "text-verdigris border-verdigris/40" },
  { key: "COMMODITIZED", title: "2. Commoditized (Deprioritize)", color: "text-crimson border-crimson/40" },
  { key: "HUMAN_MOAT", title: "3. Human-Centric Moat", color: "text-brass border-brass/40" },
];

export default function RadarPage() {
  const [forecasts, setForecasts] = useState<Forecast[]>([]);
  const [skillNodes, setSkillNodes] = useState<SkillNode[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [predicting, setPredicting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Add skill form
  const [skillName, setSkillName] = useState("");
  const [skillDomain, setSkillDomain] = useState("SOFTWARE_AI");
  const [proficiency, setProficiency] = useState(65);

  async function loadRadar() {
    const res = await fetch("/api/radar");
    const data = await res.json();
    setForecasts(data.forecasts ?? []);
    setSkillNodes(data.skillNodes ?? []);
    setGeneratedAt(data.generatedAt ?? null);
  }

  useEffect(() => {
    loadRadar();
  }, []);

  async function runPrediction() {
    setPredicting(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/radar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ injectTopN: 3 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Prediction failed");
      setStatusMsg(
        `Scanned ${data.signals_collected} arXiv & GitHub signals. Generated ${data.forecast_count} forecasts & injected ${data.injected_tasks?.length ?? 0} backlog tasks.`
      );
      await loadRadar();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Error running prediction");
    } finally {
      setPredicting(false);
    }
  }

  async function addSkillNode(e: React.FormEvent) {
    e.preventDefault();
    if (!skillName.trim()) return;
    const res = await fetch("/api/radar", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: skillName,
        domain: skillDomain,
        proficiency,
      }),
    });
    if (res.ok) {
      setSkillName("");
      await loadRadar();
    }
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-brass">
            Module 06 / arXiv cs.AI &amp; GitHub Trending Intelligence
          </p>
          <h1 className="mt-1 font-serif text-4xl">
            1–5 Year Future-Skill Radar Matrix
          </h1>
          {generatedAt && (
            <p className="mt-1 font-mono text-[11px] text-vellum">
              Last Sweep: {new Date(generatedAt).toLocaleString()}
            </p>
          )}
        </div>

        <button
          onClick={runPrediction}
          disabled={predicting}
          className="btn-brass inline-flex items-center gap-2 px-5 py-2.5 font-mono text-xs uppercase tracking-widest"
        >
          <Radar className="h-4 w-4" />
          <span>{predicting ? "Scraping Signals & Predicting..." : "Run Live Trend Sweep"}</span>
        </button>
      </div>

      {statusMsg && (
        <div className="mt-5 border border-verdigris/60 bg-verdigris/10 p-3.5 font-mono text-xs text-parchment">
          {statusMsg}
        </div>
      )}

      {/* SkillGraph Editor */}
      <section className="editorial-panel mt-6 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-4">
          <div>
            <h2 className="font-serif text-xl">Your Current SkillGraph ({skillNodes.length})</h2>
            <p className="text-xs text-vellum">
              The prediction worker compares live external signals against these nodes.
            </p>
          </div>
          <form onSubmit={addSkillNode} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              placeholder="e.g., TypeScript, RAG Eval, Japanese N3"
              className="editorial-input px-3 py-1.5 text-xs"
            />
            <select
              value={skillDomain}
              onChange={(e) => setSkillDomain(e.target.value)}
              className="editorial-input px-2.5 py-1.5 text-xs"
            >
              <option value="SOFTWARE_AI">Tech</option>
              <option value="FOREIGN_LANG">Lang</option>
              <option value="CREATIVE_DIR">Creative</option>
            </select>
            <input
              type="number"
              min={0}
              max={100}
              value={proficiency}
              onChange={(e) => setProficiency(Number(e.target.value))}
              className="editorial-input w-20 px-2.5 py-1.5 font-mono text-xs"
            />
            <button type="submit" className="btn-outline flex items-center gap-1 px-3 py-1.5 font-mono text-xs uppercase">
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {skillNodes.length === 0 ? (
            <span className="font-mono text-xs text-vellum">
              No skills seeded yet — add your core skills above before running the radar sweep.
            </span>
          ) : (
            skillNodes.map((node) => (
              <div
                key={node.id}
                className="border border-rule bg-obsidian px-3 py-1.5 font-mono text-xs"
              >
                <span className="text-parchment">{node.name}</span>
                <span className="ml-2 text-brass">{node.proficiency}%</span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 3x3 Horizon x Quadrant Matrix */}
      <div className="mt-8 space-y-8">
        {HORIZONS.map((h) => {
          const itemsForHorizon = forecasts.filter((f) => f.horizon === h.key);
          return (
            <section key={h.key} className="editorial-card p-6">
              <h2 className="border-b border-rule pb-3 font-serif text-2xl text-parchment">
                {h.label}
              </h2>

              <div className="mt-5 grid gap-5 lg:grid-cols-3">
                {QUADRANTS.map((q) => {
                  const cells = itemsForHorizon.filter((f) => f.quadrant === q.key);
                  return (
                    <div key={q.key} className="border border-rule bg-obsidian p-4">
                      <h3 className={`border-b pb-2 font-mono text-xs uppercase tracking-wider ${q.color}`}>
                        {q.title}
                      </h3>

                      <div className="mt-3 space-y-3">
                        {cells.length === 0 ? (
                          <p className="text-xs text-vellum">No forecast entries in this cell yet.</p>
                        ) : (
                          cells.map((item) => (
                            <div key={item.id} className="border-b border-rule pb-3 last:border-b-0 last:pb-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium text-parchment">
                                  {item.skillName}
                                </span>
                                <span className="font-mono text-[10px] text-vellum">
                                  {(item.confidenceScore * 100).toFixed(0)}%
                                </span>
                              </div>
                              {item.injectedToBacklog && (
                                <span className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] uppercase text-verdigris">
                                  <Sparkles className="h-3 w-3" />
                                  Injected to Task Backlog
                                </span>
                              )}
                              <p className="mt-1.5 text-xs leading-relaxed text-vellum">
                                {item.rationale}
                              </p>
                              {Array.isArray(item.signalSources) && item.signalSources.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {item.signalSources.slice(0, 2).map((sig, idx) => (
                                    <a
                                      key={idx}
                                      href={sig.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-0.5 font-mono text-[10px] text-brass hover:underline"
                                    >
                                      <span>[{sig.source}]</span>
                                      <ArrowUpRight className="h-2.5 w-2.5" />
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </AppShell>
  );
}
