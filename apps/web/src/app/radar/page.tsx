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
  { key: "YEARS_1_2", label: "Horison 1–2 Tahun" },
  { key: "YEARS_3_4", label: "Horison 3–4 Tahun" },
  { key: "YEARS_5_PLUS", label: "Horison 5+ Tahun" },
];

const QUADRANTS: Array<{
  key: Forecast["quadrant"];
  title: string;
  badgeStyle: string;
}> = [
  {
    key: "HIGH_LEVERAGE",
    title: "1. Berdaya Ungkit Tinggi (Prioritas Belajar)",
    badgeStyle: "bg-pastel-mintBg text-pastel-mintText",
  },
  {
    key: "COMMODITIZED",
    title: "2. Terkomoditisasi (Kurangi Usaha Manual)",
    badgeStyle: "bg-rose-100 text-rose-700",
  },
  {
    key: "HUMAN_MOAT",
    title: "3. Keunggulan Manusia (Strategi & Selera)",
    badgeStyle: "bg-pastel-amberBg text-pastel-amberText",
  },
];

export default function RadarPage() {
  const [forecasts, setForecasts] = useState<Forecast[]>([]);
  const [skillNodes, setSkillNodes] = useState<SkillNode[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [predicting, setPredicting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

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
      if (!res.ok) throw new Error(data.error || "Prediksi gagal");
      setStatusMsg(
        `Berhasil memindai ${data.signals_collected} sinyal arXiv & GitHub, menghasilkan ${data.forecast_count} prediksi, dan menambahkan ${data.injected_tasks?.length ?? 0} tugas ke antrean belajar.`
      );
      await loadRadar();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Gagal menjalankan radar");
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-brand-tint bg-gradient-to-r from-[#EAF3FF] to-[#F6FAFF] p-6 sm:p-8">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand shadow-sm">
            Intelijen Tren arXiv cs.AI &amp; GitHub Populer
          </span>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-ink sm:text-3xl">
            Radar Keahlian Masa Depan (1–5 Tahun)
          </h1>
          {generatedAt && (
            <p className="mt-1 text-xs text-muted">
              Pemindaian Terakhir: {new Date(generatedAt).toLocaleString("id-ID")}
            </p>
          )}
        </div>

        <button
          onClick={runPrediction}
          disabled={predicting}
          className="btn-primary inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm"
        >
          <Radar className="h-4 w-4" />
          <span>{predicting ? "Memindai Sinyal & Memprediksi..." : "Pindai Tren Terbaru"}</span>
        </button>
      </div>

      {statusMsg && (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-pastel-mintBg p-4 text-xs font-semibold text-pastel-mintText">
          {statusMsg}
        </div>
      )}

      {/* Pengelola Grafik Keahlian Pribadi */}
      <section className="clean-card mt-6 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-subtle pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">
              Grafik Keahlianmu Saat Ini ({skillNodes.length})
            </h2>
            <p className="text-xs text-muted">
              Sistem membandingkan sinyal riset &amp; industri terbaru dengan daftar keahlian ini.
            </p>
          </div>

          <form onSubmit={addSkillNode} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              placeholder="Contoh: TypeScript, AdonisJS, MongoDB, Evaluasi RAG"
              className="clean-input px-3.5 py-2 text-xs"
            />
            <select
              value={skillDomain}
              onChange={(e) => setSkillDomain(e.target.value)}
              className="clean-input px-3 py-2 text-xs"
            >
              <option value="SOFTWARE_AI">AI &amp; Sistem</option>
              <option value="FOREIGN_LANG">Pemrograman</option>
              <option value="CREATIVE_DIR">Framework &amp; DB</option>
            </select>
            <input
              type="number"
              min={0}
              max={100}
              value={proficiency}
              onChange={(e) => setProficiency(Number(e.target.value))}
              className="clean-input w-20 px-3 py-2 font-mono text-xs"
            />
            <button
              type="submit"
              className="btn-secondary inline-flex items-center gap-1 px-4 py-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah</span>
            </button>
          </form>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {skillNodes.length === 0 ? (
            <span className="text-xs text-muted">
              Belum ada keahlian tercatat — tambahkan keahlian utamamu di atas sebelum memindai tren.
            </span>
          ) : (
            skillNodes.map((node) => (
              <div
                key={node.id}
                className="inline-flex items-center gap-2 rounded-full border border-subtle bg-surfaceSoft px-3.5 py-1.5 text-xs"
              >
                <span className="font-semibold text-ink">{node.name}</span>
                <span className="font-mono font-bold text-brand">{node.proficiency}%</span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Matriks 3 Horison x 3 Kuadran */}
      <div className="mt-6 space-y-6">
        {HORIZONS.map((h) => {
          const itemsForHorizon = forecasts.filter((f) => f.horizon === h.key);
          return (
            <section key={h.key} className="clean-card p-6">
              <h2 className="border-b border-subtle pb-3 font-display text-xl font-bold text-ink">
                {h.label}
              </h2>

              <div className="mt-5 grid gap-5 lg:grid-cols-3">
                {QUADRANTS.map((q) => {
                  const cells = itemsForHorizon.filter((f) => f.quadrant === q.key);
                  return (
                    <div
                      key={q.key}
                      className="rounded-2xl border border-subtle bg-surfaceSoft p-4"
                    >
                      <span
                        className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold ${q.badgeStyle}`}
                      >
                        {q.title}
                      </span>

                      <div className="mt-4 space-y-3">
                        {cells.length === 0 ? (
                          <p className="text-xs text-muted">
                            Belum ada data prediksi pada kuadran ini.
                          </p>
                        ) : (
                          cells.map((item) => (
                            <div
                              key={item.id}
                              className="rounded-2xl border border-subtle bg-white p-3.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display text-sm font-bold text-ink">
                                  {item.skillName}
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-muted">
                                  {(item.confidenceScore * 100).toFixed(0)}%
                                </span>
                              </div>
                              {item.injectedToBacklog && (
                                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-pastel-mintBg px-2 py-0.5 text-[10px] font-bold text-pastel-mintText">
                                  <Sparkles className="h-3 w-3" />
                                  Masuk Antrean Tugas
                                </span>
                              )}
                              <p className="mt-2 text-xs leading-relaxed text-muted">
                                {item.rationale}
                              </p>
                              {Array.isArray(item.signalSources) &&
                                item.signalSources.length > 0 && (
                                  <div className="mt-2.5 flex flex-wrap gap-2">
                                    {item.signalSources.slice(0, 2).map((sig, idx) => (
                                      <a
                                        key={idx}
                                        href={sig.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand hover:underline"
                                      >
                                        <span>[{sig.source}]</span>
                                        <ArrowUpRight className="h-3 w-3" />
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
