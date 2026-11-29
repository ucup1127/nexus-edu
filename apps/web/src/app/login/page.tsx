"use client";

import { Suspense } from "react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Lock, ShieldAlert, Sparkles } from "lucide-react";

function LoginForm() {
  const params = useSearchParams();
  const error = params.get("error");

  return (
    <div className="clean-card w-full max-w-md p-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-[#4F95FF] text-white shadow-float">
            <Sparkles className="h-5 w-5" />
          </div>
          <span className="font-display text-xl font-bold text-ink">NEXUS-EDU</span>
        </div>
        <span className="rounded-full bg-brand-soft px-3 py-1 text-[11px] font-semibold text-brand">
          Akses Pemilik
        </span>
      </div>

      <h1 className="mt-6 font-display text-2xl font-bold text-ink">
        Selamat Datang Kembali
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Ruang belajar pribadi ini terkunci khusus untuk akun Google yang terdaftar pada{" "}
        <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs text-brand">
          ALLOWED_OWNER_EMAIL
        </code>
        .
      </p>

      {error && (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <div>
            <p className="font-semibold">Akses Ditolak</p>
            <p className="mt-0.5 text-rose-700">
              Email Google tersebut tidak diizinkan mengakses ruang kerja pribadi ini.
            </p>
          </div>
        </div>
      )}

      <button
        onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
        className="btn-primary mt-6 flex w-full items-center justify-center gap-2.5 py-3 text-sm"
      >
        <Lock className="h-4 w-4" />
        <span>Masuk dengan Google</span>
      </button>

      <div className="mt-6 flex items-center justify-between border-t border-subtle pt-4 text-xs">
        <Link
          href="/"
          className="inline-flex items-center gap-1 font-medium text-muted hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Beranda</span>
        </Link>
        <Link
          href="/portfolio"
          className="font-semibold text-brand hover:underline"
        >
          Lihat Portofolio Publik →
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#F4F7FC] via-[#EEF5FF] to-[#E3EFFF] px-4">
      <Suspense
        fallback={
          <div className="rounded-2xl bg-white px-6 py-4 text-sm text-muted shadow-card">
            Memuat gerbang masuk...
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </div>
  );
}
