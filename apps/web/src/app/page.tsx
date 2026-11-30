import Link from "next/link";
import {
  ArrowRight,
  Award,
  BookOpen,
  Cpu,
  Radar,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getOwnerIdentityFast } from "@/lib/auth";

export default async function HomePage() {
  const owner = await getOwnerIdentityFast();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top Navbar */}
      <header className="border-b border-subtle bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-[#4F95FF] text-white shadow-float">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <span className="font-display text-xl font-bold tracking-tight">
                NEXUS-EDU
              </span>
              <p className="text-[11px] font-medium text-muted">
                Cari Ilmu • Buat Tools • Bangun Bukti Karya
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/portfolio"
              className="btn-secondary px-4 py-2 text-xs sm:text-sm"
            >
              Portofolio
            </Link>
            <Link
              href={owner ? "/learn" : "/login"}
              className="btn-primary px-4 py-2 text-xs sm:text-sm"
            >
              {owner ? "Mulai Belajar" : "Masuk"}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-14">
        <section className="overflow-hidden rounded-3xl border border-brand-tint bg-gradient-to-br from-[#EAF3FF] via-[#F2F8FF] to-[#D6E9FF] p-6 shadow-card sm:p-12">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-white/85 px-3.5 py-1.5 text-xs font-semibold text-brand shadow-sm">
                <ShieldCheck className="h-4 w-4" />
                <span>Belajar Praktis untuk Kerja &amp; Usaha</span>
              </div>

              <h1 className="mt-5 font-display text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-5xl">
                Cari Topik, Pahami Materi, dan{" "}
                <span className="text-brand">Bangun Tools Nyata.</span>
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
                Ketik bidang yang ingin kamu kuasai — mulai dari Cyber Security, AI, hingga Otomasi. Web akan mencarikan materinya dari internet, menyusun tutorial per sesi, memberi kuis pilihan ganda, dan mengaudit proyek GitHub kamu hingga layak masuk portofolio.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href={owner ? "/learn" : "/login"}
                  className="btn-primary inline-flex items-center gap-2 px-6 py-3 text-sm"
                >
                  <span>{owner ? "Mulai Cari Topik" : "Masuk & Mulai Belajar"}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/portfolio"
                  className="btn-secondary inline-flex items-center gap-2 px-6 py-3 text-sm"
                >
                  <Award className="h-4 w-4 text-brand" />
                  <span>Lihat Portofolio Karya</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-3xl border border-white/80 bg-white/60 p-3 shadow-card backdrop-blur">
                <img
                  src="/images/mascot-hero.jpg"
                  alt="Maskot Belajar NEXUS-EDU"
                  className="h-52 w-full rounded-2xl object-cover sm:h-64"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="mt-10 grid gap-5 md:grid-cols-3">
          <div className="clean-card p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pastel-purpleBg text-pastel-purpleText">
              <BookOpen className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-ink">
              1. Cari Topik &amp; Tutorial Sesi
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Tidak perlu repot upload PDF. Cukup cari topik apa saja, AI meriset sumber internet terkini lalu menyusun tutorial terstruktur lengkap dengan kuis pilihan ganda tiap akhir sesi.
            </p>
          </div>

          <div className="clean-card p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pastel-mintBg text-pastel-mintText">
              <Cpu className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-ink">
              2. Buat Tools &amp; Cek GitHub
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Setiap kursus ditutup dengan proyek pembuatan tools/produk nyata. Push ke GitHub, tempel link repo, dan mentor AI memeriksa kode serta menerbitkan karya yang lulus ke Portofolio.
            </p>
          </div>

          <div className="clean-card p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-pastel-amberBg text-pastel-amberText">
              <Radar className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-ink">
              3. Radar Pekerjaan 1–5 Tahun
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Pantau perkembangan dunia, profesi yang paling dicari, serta keahlian 1–5 tahun ke depan dari riset internet langsung agar belajarmu selalu relevan untuk kerja maupun usaha.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
