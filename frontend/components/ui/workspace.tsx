"use client";

import type { ReactNode } from "react";
import { Notice } from "@/components/ui/app-primitives";
import { cn } from "@/lib/utils";

/** Building blocks shared by the vendor and admin pages. */
export const fieldClass = "app-input min-h-11 w-full px-3.5 py-2 text-base sm:text-sm";

export function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: ReactNode }) {
  return (
    <label className={cn("block min-w-0 text-sm font-semibold text-foreground", className)}>
      <span className="mb-1.5 block">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block font-normal leading-5 text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export function SectionTitle({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-lg font-bold text-foreground">{title}</h2>
        {description ? <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** A row of headline numbers in one card. */
export function StatRow({ items, loading = false, className, ...props }: { items: Array<{ label: string; value: string | number; helper?: string }>; loading?: boolean; className?: string } & Record<`data-${string}`, string>) {
  return (
    <dl {...props} className={cn("app-card grid grid-cols-2 gap-px overflow-hidden !bg-border", items.length === 3 ? "sm:grid-cols-3" : "lg:grid-cols-4", className)}>
      {items.map((item, index) => (
        <div key={item.label} className={cn("min-w-0 bg-card p-4 sm:p-5", items.length % 2 === 1 && index === items.length - 1 && "col-span-2 sm:col-span-1")}>
          <dt className="text-sm text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 break-words text-xl font-bold tabular-nums text-foreground sm:text-2xl">{loading ? <span className="app-skeleton block h-7 w-16 rounded" aria-label="Loading" /> : item.value}</dd>
          {item.helper ? <dd className="mt-0.5 text-sm text-muted-foreground">{item.helper}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

export function ActionMessage({ message, error, className = "mb-4" }: { message?: string; error?: string; className?: string }) {
  if (error) return <Notice tone="error" className={className}>{error}</Notice>;
  if (message) return <Notice tone="success" className={className}>{message}</Notice>;
  return null;
}
