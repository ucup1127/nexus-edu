import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const DOMAIN_META = {
  SOFTWARE_AI: {
    label: "Software & AI Engineering",
    short: "SYS / AI",
    accent: "text-brass border-brass/40 bg-brass/10",
  },
  FOREIGN_LANG: {
    label: "Foreign Languages & Linguistics",
    short: "LANG",
    accent: "text-verdigris border-verdigris/40 bg-verdigris/10",
  },
  CREATIVE_DIR: {
    label: "Creative Direction & Storytelling",
    short: "CREATIVE",
    accent: "text-parchment border-parchment/30 bg-parchment/10",
  },
} as const;

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}
