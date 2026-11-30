"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Globe2,
  Loader2,
  Radar,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import type { GlobalMacroReport } from "@/lib/ai-services";
import { DOMAIN_META } from "@/lib/utils";

export type RadarForecast = {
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

const HORIZONS: Array<{ key: RadarForecast["horizon"]; label: string }> = [
  { key: "YEARS_1_2", label: "Horison 1–2 Tahun" },
  { key: "YEARS_3_4", label: "Horison 3–4 Tahun" },
  { key: "YEARS_5_PLUS", label: "Horison 5+ Tahun" },
];

const HORIZON_SHORT: Record<RadarForecast["horizon"], string> = {
  YEARS_1_2: "1–2 Tahun",
  YEARS_3_4: "3–4 Tahun",
  YEARS_5_PLUS: "5+ Tahun",
};

const DEMAND_BADGE: Record<string, { label: string; cls: string }> = {
  NAIK_TAJAM: {
    label: "Naik Tajam",
    cls: "bg-pastel-mintBg text-pastel-mintText",
  },
  TUMBUH_STABIL: {
    label: "Tumbuh Stabil",
    cls: "bg-brand-soft text-brand",
  },
  BERUBAH_PERAN: {
    label: "Berubah Peran",
    cls: "bg-pastel-amberBg text-pastel-amberText",
  },
};

const QUADRANTS: Array<{
  key: RadarForecast["quadrant"];
  title: string;
  badgeStyle: string;
}> = [
  {
    key: "HIGH_LEVERAGE",
    title: "1. Keahlian Paling Dicari (Prioritas Belajar)",
    badgeStyle: "bg-pastel-mintBg text-pastel-mintText",
  },
  {
    key: "COMMODITIZED",
    title: "2. Skill Rutin Tergerus Otomasi/AI",
    badgeStyle: "bg-rose-100 text-rose-700",
  },
  {
    key: "HUMAN_MOAT",
    title: "3. Keunggulan Manusia (Strategi & Empati)",
    badgeStyle: "bg-pastel-amberBg text-pastel-amberText",
  },
];

export function RadarClient({
  initialMacroReport,
  initialForecasts,
  initialGeneratedAt,
  ownerEmail,
  ownerName,
}: {
  initialMacroReport: GlobalMacroReport | null;
  initialForecasts: RadarForecast[];
  initialGeneratedAt: string | null;
  ownerEmail?: string | null;
  ownerName?: string | null;
}) {
  const [macroReport, setMacroReport] = useState<GlobalMacroReport | null>(
    initialMacroReport
  );
  const [forecasts, setForecasts] = useState<RadarForecast[]>(initialForecasts);
  const [generatedAt, setGeneratedAt] = useState<string | null>(initialGeneratedAt);
  const [predicting, setPredicting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadRadar() {
    const res = await fetch("/api/radar");
    const data = await res.json();
    setMacroReport(data.macroReport ?? null);
    setForecasts(data.forecasts ?? []);
    setGeneratedAt(data.generatedAt ?? null);
  }

  async function runPrediction() {
    setPredicting(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/radar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Riset tren gagal");
      setStatusMsg(
        `Berhasil meriset ${data.signals_collected ?? 0} sumber internet, memetakan ${data.jobs_count ?? 0} proyeksi pekerjaan & ${data.forecast_count ?? 0} keahlian masa depan.`
      );
      await loadRadar();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menjalankan radar tren");
    } finally {
      setPredicting(false);
    }
  }

  return (
    <AppShell ownerEmail={ownerEmail} ownerName={ownerName}>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-brand-tint bg-gradient-to-r from-[#EAF3FF] to-[#F6FAFF] p-6 sm:p-8">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand shadow-sm">
            <Globe2 className="h-3.5 w-3.5" />
            <span>Riset Data Internet Global • Lintas Industri</span>
          </span>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-ink sm:text-3xl">
            Tren Dunia, Pekerjaan &amp; Keahlian (1–5 Tahun)
          </h1>
          <p className="mt-1 max-w-2xl text-xs text-muted sm:text-sm">
            Memetakan arah perkembangan dunia saat ini, profesi yang paling dibutuhkan 1–5 tahun ke depan, serta keahlian yang harus disiapkan berdasarkan riset internet terkini.
          </p>
          {generatedAt && (
            <p className="mt-2 text-xs text-muted">
              Pemindaian Terakhir: {new Date(generatedAt).toLocaleString("id-ID")}
            </p>
          )}
        </div>

        <button
          onClick={runPrediction}
          disabled={predicting}
          className="btn-primary inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm"
        >
          {predicting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Meriset Data Internet...</span>
            </>
          ) : (
            <>
              <Radar className="h-4 w-4" />
              <span>Riset Tren Dunia Terbaru</span>
            </>
          )}
        </button>
      </div>

      {statusMsg && (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-pastel-mintBg p-4 text-xs font-semibold text-pastel-mintText">
          {statusMsg}
        </div>
      )}

      {errorMsg && (
        <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {!macroReport && forecasts.length === 0 ? (
        <section className="clean-card mt-6 py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-brand">
            <Globe2 className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-ink">
            Belum Ada Laporan Tren Dunia
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            Klik tombol <strong className="text-ink">Riset Tren Dunia Terbaru</strong> di atas agar AI mengambil data riset terkini dari internet tentang kondisi dunia, proyeksi pekerjaan, dan keahlian 1–5 tahun ke depan.
          </p>
        </section>
      ) : (
        <>
          {macroReport && (
            <section className="clean-card mt-6 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-brand">
                    1. Gambaran Makro Dunia
                  </span>
                  <h2 className="mt-1 font-display text-xl font-bold text-ink">
                    Perkembangan Dunia &amp; Industri Saat Ini
                  </h2>
                </div>
              </div>

              <div className="mt-4 whitespace-pre-line text-sm leading-7 text-ink/90">
                {macroReport.world_overview}
              </div>

              {macroReport.key_global_shifts?.length > 0 && (
                <div className="mt-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">
                    Pergeseran Besar Lintas Sektor
                  </p>
                  <ul className="mt-2.5 grid gap-2.5 md:grid-cols-2">
                    {macroReport.key_global_shifts.map((shift, idx) => (
                      <li
                        key={idx}
                        className="rounded-2xl border border-subtle bg-surfaceSoft p-3.5 text-xs leading-6 text-ink"
                      >
                        {shift}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {macroReport.citations?.length > 0 && (
                <div className="mt-5 border-t border-subtle pt-4">
                  <p className="text-xs font-semibold text-muted">
                    Sumber Referensi Internet:
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {macroReport.citations.map((c, idx) => (
                      <a
                        key={idx}
                        href={c.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-subtle bg-surfaceSoft px-3 py-1 text-[11px] font-medium text-brand hover:border-brand/40"
                      >
                        <span className="max-w-[220px] truncate">{c.title}</span>
                        <ArrowUpRight className="h-3 w-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {macroReport && macroReport.in_demand_jobs?.length > 0 && (
            <section className="clean-card mt-6 p-6">
              <div className="border-b border-subtle pb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-pastel-mintText">
                  2. Proyeksi Pasar Kerja (1–5 Tahun)
                </span>
                <h2 className="mt-1 font-display text-xl font-bold text-ink">
                  Pekerjaan yang Diproyeksikan Paling Dibutuhkan
                </h2>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {macroReport.in_demand_jobs.map((job, idx) => {
                  const badge =
                    DEMAND_BADGE[job.demand_trend] ?? DEMAND_BADGE.TUMBUH_STABIL;
                  return (
                    <article
                      key={idx}
                      className="flex flex-col justify-between rounded-2xl border border-subtle bg-surfaceSoft p-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
                            <Briefcase className="h-3.5 w-3.5 text-brand" />
                            <span>{job.industry_sector}</span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.cls}`}
                          >
                            <TrendingUp className="h-3 w-3" />
                            <span>{badge.label}</span>
                          </span>
                        </div>

                        <h3 className="mt-2.5 font-display text-base font-bold text-ink">
                          {job.role_title}
                        </h3>
                        <p className="mt-0.5 text-[11px] font-semibold text-brand">
                          Horison: {HORIZON_SHORT[job.horizon] ?? job.horizon}
                        </p>

                        <p className="mt-2 text-xs leading-relaxed text-muted">
                          {job.why_needed}
                        </p>

                        {job.core_skills_needed?.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {job.core_skills_needed.map((sk, sIdx) => (
                              <span
                                key={sIdx}
                                className="rounded-full border border-subtle bg-white px-2.5 py-0.5 text-[11px] font-medium text-ink"
                              >
                                {sk}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 border-t border-subtle pt-3">
                        <Link
                          href={`/learn?topic=${encodeURIComponent(
                            `${job.role_title}: ${(job.core_skills_needed ?? []).slice(0, 3).join(", ")}`
                          )}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                        >
                          <span>Buat Kursus untuk Profesi Ini</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>

              {macroReport.shrinking_or_automated_roles?.length > 0 && (
                <div className="mt-6 rounded-2xl border border-rose-200/70 bg-rose-50/50 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-700">
                    <TrendingDown className="h-4 w-4" />
                    <span>Pekerjaan Rutin yang Menyusut / Bertransformasi</span>
                  </p>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {macroReport.shrinking_or_automated_roles.map((r, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-rose-200/60 bg-white p-3 text-xs"
                      >
                        <p className="font-bold text-ink">{r.role_title}</p>
                        <p className="mt-1 text-muted">{r.reason}</p>
                        <p className="mt-1.5 font-semibold text-brand">
                          Arah transisi: {r.transition_to}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          <div className="mt-6 space-y-6">
            {HORIZONS.map((h) => {
              const itemsForHorizon = forecasts.filter((f) => f.horizon === h.key);
              if (itemsForHorizon.length === 0) return null;
              return (
                <section key={h.key} className="clean-card p-6">
                  <h2 className="border-b border-subtle pb-3 font-display text-xl font-bold text-ink">
                    Keahlian yang Dibutuhkan — {h.label}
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
                                Belum ada data pada kuadran ini.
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
                                  <p className="mt-2 text-xs leading-relaxed text-muted">
                                    {item.rationale}
                                  </p>
                                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-2.5">
                                    <div className="flex flex-wrap gap-2">
                                      {Array.isArray(item.signalSources) &&
                                        item.signalSources.slice(0, 2).map((sig, idx) => (
                                          <a
                                            key={idx}
                                            href={sig.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand hover:underline"
                                          >
                                            <span>[{sig.source || "Sumber"}]</span>
                                            <ArrowUpRight className="h-3 w-3" />
                                          </a>
                                        ))}
                                    </div>
                                    {q.key !== "COMMODITIZED" && (
                                      <Link
                                        href={`/learn?topic=${encodeURIComponent(item.skillName)}`}
                                        className="text-[11px] font-bold text-brand hover:underline"
                                      >
                                        Pelajari →
                                      </Link>
                                    )}
                                  </div>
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
        </>
      )}
    </AppShell>
  );
}
