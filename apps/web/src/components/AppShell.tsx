"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Award,
  BookOpen,
  Compass,
  Flame,
  FolderGit2,
  Home,
  LogOut,
  Menu,
  Radar,
  Search,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Beranda", icon: Home },
  { href: "/learn", label: "Perpustakaan", icon: BookOpen },
  { href: "/ingest", label: "Unggah Materi", icon: Upload },
  { href: "/tasks", label: "Proyek & Tugas", icon: FolderGit2 },
  { href: "/radar", label: "Radar Karir", icon: Radar },
  { href: "/portfolio", label: "Portofolio", icon: Compass },
];

export function AppShell({
  children,
  ownerEmail,
  ownerName,
  streakDays = 0,
  verifiedCount = 0,
}: {
  children: React.ReactNode;
  ownerEmail?: string | null;
  ownerName?: string | null;
  streakDays?: number;
  verifiedCount?: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  function handleQuickSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim()) {
      router.push("/ingest");
      return;
    }
    router.push(`/ingest?q=${encodeURIComponent(searchQuery.trim())}`);
  }

  const displayName = ownerName || ownerEmail?.split("@")[0] || "Pemilik";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        {/* Desktop Left Sidebar */}
        <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-subtle bg-surface px-4 py-6 lg:flex">
          <div>
            {/* Brand Header */}
            <Link href="/dashboard" className="flex items-center gap-3 px-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-[#4F95FF] text-white shadow-float">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-xl font-bold tracking-tight text-ink">
                  NEXUS-EDU
                </p>
                <p className="text-[11px] font-medium text-muted">
                  Belajar • Praktik • Berkarya
                </p>
              </div>
            </Link>

            {/* Primary Navigation */}
            <nav className="mt-8 space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                      active
                        ? "bg-brand-soft font-semibold text-brand"
                        : "text-muted hover:bg-surfaceSoft hover:text-ink"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-[18px] w-[18px]",
                        active ? "text-brand" : "text-muted"
                      )}
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-4">
            {/* Personal AI Worker Quick Card */}
            <div className="rounded-2xl border border-brand-tint bg-gradient-to-br from-[#F0F6FF] to-[#E2EEFF] p-4">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-500">
                  <Award className="h-4 w-4" />
                </div>
                <p className="font-display text-sm font-bold text-ink">
                  Asisten Mentor AI
                </p>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Unggah PDF atau tempel URL artikel untuk dirangkum otomatis ke Bahasa Indonesia.
              </p>
              <Link
                href="/ingest"
                className="btn-primary mt-3 flex w-full items-center justify-center py-2 text-xs"
              >
                Unggah Materi Baru
              </Link>
            </div>

            {/* Owner Profile Footer */}
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-subtle bg-surfaceSoft p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand font-display text-sm font-bold text-white">
                  {initial}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">
                    {displayName}
                  </p>
                  <p className="truncate text-[11px] text-muted">
                    {verifiedCount} Karya Lulus
                  </p>
                </div>
              </div>
              <button
                onClick={() => signOut({ callbackUrl: "/" })}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-white hover:text-rose-500"
                title="Keluar"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile Slide-Over Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-ink/30 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col justify-between bg-surface p-5 shadow-2xl">
              <div>
                <div className="flex items-center justify-between">
                  <Link
                    href="/dashboard"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <span className="font-display text-lg font-bold">NEXUS-EDU</span>
                  </Link>
                  <button
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-full p-1.5 text-muted hover:bg-canvas"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <nav className="mt-6 space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active =
                      pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium",
                          active
                            ? "bg-brand-soft font-semibold text-brand"
                            : "text-muted hover:bg-canvas hover:text-ink"
                        )}
                      >
                        <Icon className="h-[18px] w-[18px]" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <button
                onClick={() => signOut({ callbackUrl: "/" })}
                className="btn-secondary flex w-full items-center justify-center gap-2 py-2.5 text-xs text-rose-600"
              >
                <LogOut className="h-4 w-4" />
                <span>Keluar Akun</span>
              </button>
            </aside>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-6">
          {/* Top Utility Header */}
          <header className="sticky top-0 z-30 border-b border-subtle bg-canvas/90 px-4 py-3.5 backdrop-blur-md sm:px-6 lg:px-8">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 lg:hidden">
                <button
                  onClick={() => setMobileMenuOpen(true)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-subtle bg-surface text-ink"
                  aria-label="Buka menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <span className="font-display text-lg font-bold text-ink">
                  NEXUS-EDU
                </span>
              </div>

              <form
                onSubmit={handleQuickSearch}
                className="relative hidden max-w-md flex-1 sm:block"
              >
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari materi, konsep, atau tugas proyek..."
                  className="w-full rounded-full border border-subtle bg-surface py-2 pl-10 pr-4 text-sm text-ink placeholder:text-muted focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/15"
                />
              </form>

              <div className="flex items-center gap-2.5 sm:gap-3">
                <div className="flex items-center gap-1.5 rounded-full border border-subtle bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-sm">
                  <Flame className="h-4 w-4 text-amber-500" />
                  <span>{streakDays} hari</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-full border border-subtle bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-sm">
                  <Award className="h-4 w-4 text-brand" />
                  <span>{verifiedCount} karya</span>
                </div>
              </div>
            </div>
          </header>

          <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-subtle bg-surface/95 px-1 py-1.5 backdrop-blur-md lg:hidden">
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium",
                active ? "text-brand" : "text-muted"
              )}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-[64px]">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
