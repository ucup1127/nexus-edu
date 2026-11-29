import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const DOMAIN_META = {
  SOFTWARE_AI: {
    label: "Rekayasa Perangkat Lunak & AI",
    short: "Teknologi & AI",
    badge: "bg-pastel-purpleBg text-pastel-purpleText border-pastel-purpleText/20",
    iconBg: "bg-pastel-purpleBg text-pastel-purpleText",
  },
  FOREIGN_LANG: {
    label: "Bahasa Asing & Linguistik",
    short: "Bahasa Asing",
    badge: "bg-pastel-coralBg text-pastel-coralText border-pastel-coralText/20",
    iconBg: "bg-pastel-coralBg text-pastel-coralText",
  },
  CREATIVE_DIR: {
    label: "Arahan Kreatif & Storytelling",
    short: "Kreatif",
    badge: "bg-pastel-mintBg text-pastel-mintText border-pastel-mintText/20",
    iconBg: "bg-pastel-mintBg text-pastel-mintText",
  },
} as const;

export const TASK_STATUS_ID: Record<string, string> = {
  BACKLOG: "Antrean",
  SCHEDULED: "Terjadwal",
  IN_PROGRESS: "Dikerjakan",
  SUBMITTED: "Menunggu Audit",
  PASSED: "Lulus",
  REMEDIAL: "Perlu Revisi",
};

export const MATERIAL_STATUS_ID: Record<string, string> = {
  PENDING: "Menunggu",
  PROCESSING: "Diproses",
  READY: "Siap",
  FAILED: "Gagal",
};

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} mnt`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h} jam ${m} mnt` : `${h} jam`;
}

export function formatDateId(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return date.toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}
