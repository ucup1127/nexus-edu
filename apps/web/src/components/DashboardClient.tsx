"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, RefreshCw, Send } from "lucide-react";
import { DOMAIN_META, formatDateId, formatMinutes } from "@/lib/utils";

type ScheduleItem = {
  id: string;
  title: string;
  domain: keyof typeof DOMAIN_META;
  scheduledDate: string;
  startTimeLabel: string;
  durationMinutes: number;
  isReviewSession: boolean;
  status: string;
  syncedToN8n: boolean;
  taskId: string | null;
};

export function DashboardActions({
  initialMissedCount,
}: {
  initialMissedCount: number;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function runAction(action: "generate" | "reschedule_missed" | "sync_n8n") {
    setBusy(action);
    setMessage(null);
    try {
      const res = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Aksi gagal dijalankan");

      if (action === "generate") {
        setMessage(`Berhasil menyusun ${data.createdCount} sesi belajar untuk 7 hari ke depan.`);
      } else if (action === "reschedule_missed") {
        setMessage(`Berhasil menggeser ${data.rescheduledCount} sesi yang terlewat.`);
      } else {
        setMessage(
          data.dispatched
            ? `Berhasil mengirim ${data.count} sesi ke webhook n8n.`
            : data.reason || "Sinkronisasi n8n dilewati."
        );
      }
      window.location.reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        onClick={() => runAction("generate")}
        disabled={busy !== null}
        className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
      >
        <CalendarClock className="h-3.5 w-3.5" />
        <span>{busy === "generate" ? "Menyusun..." : "Susun Rencana 7 Hari"}</span>
      </button>

      {initialMissedCount > 0 && (
        <button
          onClick={() => runAction("reschedule_missed")}
          disabled={busy !== null}
          className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Jadwalkan Ulang ({initialMissedCount})</span>
        </button>
      )}

      <button
        onClick={() => runAction("sync_n8n")}
        disabled={busy !== null}
        className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs"
      >
        <Send className="h-3.5 w-3.5" />
        <span>{busy === "sync_n8n" ? "Mengirim..." : "Sinkron n8n"}</span>
      </button>

      {message && (
        <span className="text-xs font-medium text-brand">{message}</span>
      )}
    </div>
  );
}

export function ScheduleSessionRow({ session }: { session: ScheduleItem }) {
  const [status, setStatus] = useState(session.status);
  const [updating, setUpdating] = useState(false);
  const domain = DOMAIN_META[session.domain];

  async function markComplete() {
    setUpdating(true);
    try {
      const res = await fetch("/api/schedule", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.id, status: "COMPLETED" }),
      });
      if (res.ok) setStatus("COMPLETED");
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-subtle bg-surfaceSoft p-4 transition-colors hover:border-brand/30">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-brand">
            {formatDateId(session.scheduledDate)} • {session.startTimeLabel}
          </span>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${domain.badge}`}
          >
            {domain.short}
          </span>
          {session.isReviewSession && (
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
              Ulasan SM-2
            </span>
          )}
          <span className="text-xs text-muted">
            {formatMinutes(session.durationMinutes)}
          </span>
        </div>
        <p className="truncate font-display text-base font-bold text-ink">
          {session.title}
        </p>
      </div>

      <div className="flex items-center gap-2">
        {session.taskId && (
          <Link
            href={`/tasks?taskId=${session.taskId}`}
            className="btn-secondary px-3.5 py-1.5 text-xs"
          >
            Buka Tugas
          </Link>
        )}
        {status === "COMPLETED" ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-pastel-mintBg px-3 py-1.5 text-xs font-semibold text-pastel-mintText">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Selesai
          </span>
        ) : (
          <button
            onClick={markComplete}
            disabled={updating}
            className="btn-primary px-3.5 py-1.5 text-xs"
          >
            {updating ? "..." : "Tandai Selesai"}
          </button>
        )}
      </div>
    </div>
  );
}
