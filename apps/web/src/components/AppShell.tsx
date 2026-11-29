"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  BookOpen,
  Compass,
  FolderGit2,
  LayoutDashboard,
  LogOut,
  Radar,
  Upload,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Index / Today", icon: LayoutDashboard },
  { href: "/ingest", label: "Ingest", icon: Upload },
  { href: "/learn", label: "Library & Mentor", icon: BookOpen },
  { href: "/tasks", label: "Tasks & Grader", icon: FolderGit2 },
  { href: "/radar", label: "Skill Radar", icon: Radar },
  { href: "/portfolio", label: "Public Folio", icon: Compass },
];

export function AppShell({
  children,
  ownerEmail,
}: {
  children: React.ReactNode;
  ownerEmail?: string | null;
}) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-obsidian text-parchment">
      <header className="border-b border-rule bg-charcoal">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="group flex items-baseline gap-3">
              <span className="font-serif text-2xl tracking-tight text-parchment">
                NEXUS—EDU
              </span>
              <span className="border border-brass/40 bg-brass/10 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-brass">
                Personal AI Mentor
              </span>
            </Link>
          </div>

          <nav className="flex flex-wrap items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-2 border px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors",
                    active
                      ? "border-brass bg-brass/15 text-brass"
                      : "border-transparent text-vellum hover:border-rule hover:text-parchment"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-3">
            {ownerEmail && (
              <span className="hidden font-mono text-[11px] text-vellum lg:inline">
                {ownerEmail}
              </span>
            )}
            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="btn-outline flex items-center gap-1.5 px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-wider"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Exit</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-8">{children}</main>
    </div>
  );
}
