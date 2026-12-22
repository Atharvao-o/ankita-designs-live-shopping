"use client";

import Link from "next/link";
import { Search, X } from "lucide-react";
import { AppImage } from "@/components/ui/app-image";
import { AppStatusPill, LiveBadge } from "@/components/ui/app-primitives";
import type { Exhibition } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Filters as you type, so there is no submit button. */
export function SearchBar({ value, onChange, placeholder, className }: { value: string; onChange: (value: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input type="text" role="searchbox" value={value} onChange={(event) => onChange(event.target.value)} aria-label={placeholder} placeholder={placeholder} className="app-input h-12 w-full pl-11 pr-12 text-base sm:text-sm" />
      {value ? (
        <button type="button" onClick={() => onChange("")} className="app-icon-button absolute right-0.5 top-0.5 text-muted-foreground" aria-label="Clear search">
          <X className="h-4 w-4" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export function FilterChips<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<readonly [T, string]>; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="app-no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
      {options.map(([option, text]) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={cn("min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold", value === option ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:border-primary")}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function formatEventDates(startDate?: string, endDate?: string) {
  const format = (value?: string) => {
    const date = value ? new Date(value) : null;
    return date && !Number.isNaN(date.valueOf()) ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
  };
  const start = format(startDate);
  const end = format(endDate);
  if (!start) return "Dates to be announced";
  return end && end !== start ? `${start} – ${end}` : start;
}

export function ExhibitionCard({ exhibition }: { exhibition: Exhibition }) {
  const stallCount = exhibition.stallCount ?? exhibition.stall_count ?? 0;
  const isLive = exhibition.status === "live";

  return (
    <Link href={`/exhibition/${exhibition.id}`} className="app-card app-hover-lift group flex flex-col overflow-hidden">
      <div className="relative aspect-[16/9] bg-muted">
        <AppImage src={exhibition.bannerImage || "/stalls/stall-placeholder.png"} alt="" fallbackSrc="/stalls/stall-placeholder.png" className="absolute inset-0 h-full w-full !rounded-none" />
        {isLive ? <LiveBadge className="absolute left-3 top-3" /> : null}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="line-clamp-2 text-lg font-bold leading-6 text-foreground group-hover:text-primary">{exhibition.title}</h2>
          {isLive ? null : <AppStatusPill status={exhibition.status === "scheduled" ? "upcoming" : exhibition.status} />}
        </div>
        {exhibition.description ? <p className="mt-1.5 line-clamp-2 text-sm leading-6 text-muted-foreground">{exhibition.description}</p> : null}
        <p className="mt-auto pt-3 text-sm font-medium text-foreground">
          {formatEventDates(exhibition.startDate, exhibition.endDate)}
          <span className="text-muted-foreground"> · {stallCount} {stallCount === 1 ? "stall" : "stalls"}</span>
        </p>
      </div>
    </Link>
  );
}
