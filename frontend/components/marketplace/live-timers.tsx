"use client";

import { Clock3, Radio } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Exhibition } from "@/lib/types";
import { cn } from "@/lib/utils";

type Size = "sm" | "md";

function parseTime(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date;
}

function formatDuration(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${secs}s`;
  return `${secs}s`;
}

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const intervalId = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(intervalId);
  }, [intervalMs]);
  return now;
}

export function ExhibitionLiveCountdown({
  exhibition,
  className,
  size = "sm",
  showIcon = true
}: {
  exhibition: Pick<Exhibition, "status" | "startDate" | "endDate">;
  className?: string;
  size?: Size;
  showIcon?: boolean;
}) {
  const now = useNow();
  const start = useMemo(() => parseTime(exhibition.startDate), [exhibition.startDate]);
  const end = useMemo(() => parseTime(exhibition.endDate), [exhibition.endDate]);
  const isLiveByTime = Boolean(start && start.getTime() <= now && (!end || end.getTime() > now));
  const isLive = exhibition.status === "live" || isLiveByTime;
  const isUpcoming = exhibition.status === "scheduled" && Boolean(start && start.getTime() > now);
  const isEnded = exhibition.status === "ended" || Boolean(end && end.getTime() <= now);

  let label = "Dates to be announced";
  let helper = "";
  let tone = "border-border bg-muted text-muted-foreground ";

  if (isLive) {
    label = "Live now";
    helper = start ? `Started ${formatDuration(now - start.getTime())} ago` : "Open for customers";
    tone = "border-success/35 bg-success/10 text-success";
  } else if (isUpcoming && start) {
    label = `Starts in ${formatDuration(start.getTime() - now)}`;
    helper = "Upcoming exhibition";
    tone = "border-warning/35 bg-warning/10 text-warning";
  } else if (isEnded) {
    label = "Ended";
    helper = end ? `Closed ${formatDuration(now - end.getTime())} ago` : "Exhibition closed";
  }

  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-2 rounded-full border font-bold",
        size === "md" ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs",
        tone,
        className
      )}
      title={helper || label}
    >
      {showIcon ? <Clock3 className={cn("shrink-0", size === "md" ? "h-4 w-4" : "h-3.5 w-3.5")} /> : null}
      <span className="truncate">{label}</span>
    </span>
  );
}

export function LiveElapsedCounter({
  startedAt,
  status = "live",
  label = "Live for",
  className,
  size = "sm"
}: {
  startedAt?: string | null;
  status?: string | null;
  label?: string;
  className?: string;
  size?: Size;
}) {
  const now = useNow();
  const started = useMemo(() => parseTime(startedAt), [startedAt]);
  const isLive = status === "live";
  const text = isLive && started ? `${label} ${formatDuration(now - started.getTime())}` : isLive ? "Live now" : "Not live";

  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-2 rounded-full border border-success/35 bg-success/10 font-semibold text-success",
        size === "md" ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs",
        !isLive && "border-border bg-muted text-muted-foreground ",
        className
      )}
      title={started ? `Started at ${started.toLocaleString("en-IN")}` : text}
    >
      <Radio className={cn("shrink-0", isLive ? "" : "", size === "md" ? "h-4 w-4" : "h-3.5 w-3.5")} />
      <span className="truncate">{text}</span>
    </span>
  );
}
