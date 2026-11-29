"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, RefreshCw, Send } from "lucide-react";
import { DOMAIN_META, formatMinutes } from "@/lib/utils";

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
      if (!res.ok) throw new Error(data.error || "Action failed");

      if (action === "generate") {
        setMessage(`Generated ${data.createdCount} adaptive sessions for the next 7 days.`);
      } else if (action === "reschedule_missed") {
        setMessage(`Rescheduled ${data.rescheduledCount} missed sessions dynamically.`);
      } else {
        setMessage(
          data.dispatched
            ? `Dispatched ${data.count} sessions to n8n webhook.`
            : data.reason || "n8n sync skipped."
        );
      }
      window.location.reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error executing action");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        onClick={() => runAction("generate")}
        disabled={busy !== null}
        className="btn-brass inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-xs uppercase tracking-wider"
      >
        <CalendarClock className="h-3.5 w-3.5" />
        <span>{busy === "generate" ? "Planning..." : "Rebuild 7-Day Plan"}</span>
      </button>

      {initialMissedCount > 0 && (
        <button
          onClick={() => runAction("reschedule_missed")}
          disabled={busy !== null}
          className="border border-crimson bg-crimson/15 px-3.5 py-2 font-mono text-xs uppercase tracking-wider text-parchment hover:bg-crimson/25"
        >
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Reschedule Missed ({initialMissedCount})</span>
          </span>
        </button>
      )}

      <button
        onClick={() => runAction("sync_n8n")}
        disabled={busy !== null}
        className="btn-outline inline-flex items-center gap-1.5 px-3.5 py-2 font-mono text-xs uppercase tracking-wider"
      >
        <Send className="h-3.5 w-3.5" />
        <span>{busy === "sync_n8n" ? "Syncing..." : "Sync n8n"}</span>
      </button>

      {message && (
        <span className="font-mono text-xs text-brass">{message}</span>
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
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule py-3.5 last:border-b-0">
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-brass">
            {session.scheduledDate.slice(0, 10)} · {session.startTimeLabel}
          </span>
          <span className={`border px-1.5 py-0.5 font-mono text-[10px] uppercase ${domain.accent}`}>
            {domain.short}
          </span>
          {session.isReviewSession && (
            <span className="border border-crimson/50 bg-crimson/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-crimson">
              SM-2 Review
            </span>
          )}
          <span className="font-mono text-[11px] text-vellum">
            {formatMinutes(session.durationMinutes)}
          </span>
        </div>
        <p className="font-serif text-lg text-parchment">{session.title}</p>
      </div>

      <div className="flex items-center gap-2">
        {session.taskId && (
          <Link
            href={`/tasks?taskId=${session.taskId}`}
            className="btn-outline px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider"
          >
            Open Brief
          </Link>
        )}
        {status === "COMPLETED" ? (
          <span className="inline-flex items-center gap-1 font-mono text-xs text-verdigris">
            <CheckCircle2 className="h-4 w-4" />
            Done
          </span>
        ) : (
          <button
            onClick={markComplete}
            disabled={updating}
            className="btn-outline px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider"
          >
            {updating ? "..." : "Complete"}
          </button>
        )}
      </div>
    </div>
  );
}
