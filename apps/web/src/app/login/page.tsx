"use client";

import { Suspense } from "react";
import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Lock, ShieldAlert } from "lucide-react";

function LoginForm() {
  const params = useSearchParams();
  const error = params.get("error");

  return (
    <div className="w-full max-w-md border border-rule bg-charcoal p-8">
      <div className="mb-6 flex items-center justify-between border-b border-rule pb-4">
        <span className="font-serif text-2xl">NEXUS—EDU</span>
        <span className="border border-brass/40 bg-brass/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-brass">
          Single-Owner Vault
        </span>
      </div>

      <h1 className="font-serif text-3xl text-parchment">Owner Authentication</h1>
      <p className="mt-2 text-sm leading-relaxed text-vellum">
        Private workspace routes are strictly locked to the whitelisted{" "}
        <code className="font-mono text-xs text-brass">ALLOWED_OWNER_EMAIL</code>{" "}
        identity via Google OAuth.
      </p>

      {error && (
        <div className="mt-5 flex items-start gap-2.5 border border-crimson/60 bg-crimson/10 p-3 text-xs text-parchment">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
          <div>
            <p className="font-mono uppercase tracking-wider text-crimson">Access Denied</p>
            <p className="mt-1 text-vellum">
              Your Google account is not authorized as the NEXUS-EDU owner.
            </p>
          </div>
        </div>
      )}

      <button
        onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
        className="btn-brass mt-7 flex w-full items-center justify-center gap-2 px-5 py-3 font-mono text-xs uppercase tracking-widest"
      >
        <Lock className="h-4 w-4" />
        <span>Continue with Google</span>
      </button>

      <div className="mt-6 border-t border-rule pt-4 text-center">
        <Link
          href="/portfolio"
          className="font-mono text-xs uppercase tracking-wider text-vellum hover:text-brass"
        >
          View Public Portfolio Showcase →
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-obsidian px-4">
      <Suspense fallback={<div className="font-mono text-xs text-vellum">Loading gate...</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
