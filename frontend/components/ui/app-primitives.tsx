"use client";

import Link from "next/link";
import type { HTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertCircle, BadgeCheck, CheckCircle2, Info, PackageOpen, TriangleAlert } from "lucide-react";
import { AppImage } from "@/components/ui/app-image";
import { buttonStyles } from "@/components/ui/button";
import { cn, formatPrice } from "@/lib/utils";

export function AppBrand({
  context = "Live shopping",
  href = "/",
  compact = false,
  className
}: {
  context?: string;
  href?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link href={href} className={cn("flex min-h-11 min-w-0 items-center gap-2.5 rounded-control", className)} aria-label="Ankita Designs home">
      <span className={cn("ad-monogram grid shrink-0 place-items-center rounded-control font-bold", compact ? "h-9 w-9 text-sm" : "h-11 w-11 text-base")}>AD</span>
      <span className="min-w-0 leading-tight">
        <span className={cn("block truncate font-bold text-foreground", compact ? "text-[15px]" : "text-base")}>Ankita Designs</span>
        <span className="block truncate text-xs font-medium text-muted-foreground">{context}</span>
      </span>
    </Link>
  );
}

export function AppCard({
  children,
  className,
  flat = false,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  flat?: boolean;
}) {
  return (
    <div {...props} className={cn(flat ? "app-card-flat" : "app-card", className)}>
      {children}
    </div>
  );
}

export function AppStatCard({
  label,
  value,
  helper,
  icon: Icon,
  compact = false,
  className
}: {
  label: string;
  value: string | number;
  helper?: string;
  icon?: LucideIcon;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("app-card min-w-0", compact ? "p-3.5" : "p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <p className="text-sm font-medium">{label}</p>
        {Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden /> : null}
      </div>
      <p className={cn("mt-1.5 break-words font-bold leading-tight tabular-nums text-foreground", compact ? "text-xl" : "text-2xl")}>{value}</p>
      {helper ? <p className="mt-1 text-sm leading-5 text-muted-foreground">{helper}</p> : null}
    </div>
  );
}

export function AppEmptyState({
  icon: Icon = PackageOpen,
  title,
  description,
  actionHref,
  actionLabel,
  onAction,
  compact = false,
  className
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  actionHref?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-card border border-dashed border-border bg-card text-center", compact ? "p-6" : "px-6 py-12", className)}>
      <Icon className={cn("text-muted-foreground", compact ? "h-7 w-7" : "h-9 w-9")} strokeWidth={1.6} aria-hidden />
      <h2 className="mt-3 text-lg font-bold text-foreground">{title}</h2>
      {description ? <p className="mt-1.5 max-w-md text-sm leading-6 text-muted-foreground">{description}</p> : null}
      {actionLabel && actionHref ? (
        <Link href={actionHref} className={buttonStyles("primary", "mt-5")}>{actionLabel}</Link>
      ) : actionLabel && onAction ? (
        <button type="button" onClick={onAction} className={buttonStyles("primary", "mt-5")}>{actionLabel}</button>
      ) : null}
    </div>
  );
}

/** Error, warning, success or neutral message. The icon carries the tone as well as the colour. */
export function Notice({ tone = "info", children, className }: { tone?: "error" | "warning" | "success" | "info"; children: ReactNode; className?: string }) {
  const Icon = tone === "error" ? AlertCircle : tone === "warning" ? TriangleAlert : tone === "success" ? CheckCircle2 : Info;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-control border px-4 py-3 text-sm font-medium leading-6",
        tone === "error" && "border-destructive/40 bg-destructive/10 text-destructive",
        tone === "warning" && "border-warning/40 bg-warning/10 text-warning",
        tone === "success" && "border-success/40 bg-success/10 text-success",
        tone === "info" && "border-border bg-muted text-foreground",
        className
      )}
    >
      <Icon className="mt-1 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 break-words">{children}</div>
    </div>
  );
}

export function AppLoadingState({ rows = 3, className = "" }: { rows?: number; className?: string }) {
  return (
    <div role="status" aria-label="Loading" className={cn("grid gap-3", className)}>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="app-skeleton min-h-28 rounded-card" />
      ))}
    </div>
  );
}

const goodStatuses = ["live", "active", "approved", "accepted", "paid", "assigned", "confirmed", "delivered", "fulfilled", "on sale"];
const waitingStatuses = ["pending", "scheduled", "upcoming", "starting-soon", "paused", "break", "busy", "changes_requested", "correction_required", "placed", "packing", "packed", "shipped", "requested", "in review", "unpaid", "pending_payment"];
const badStatuses = ["rejected", "denied", "failed", "cancelled", "blocked", "expired"];

export function AppStatusPill({ status, className }: { status?: string | null; className?: string }) {
  const normalized = (status || "offline").toLowerCase();
  const tone = goodStatuses.includes(normalized)
    ? "border-success/35 bg-success/10 text-success"
    : waitingStatuses.includes(normalized)
      ? "border-warning/35 bg-warning/10 text-warning"
      : badStatuses.includes(normalized)
        ? "border-destructive/35 bg-destructive/10 text-destructive"
        : "border-border bg-muted text-muted-foreground";
  const label = normalized.replace(/[_-]/g, " ");

  return <span className={cn("inline-flex min-h-7 shrink-0 items-center whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold", tone, className)}>{label.charAt(0).toUpperCase() + label.slice(1)}</span>;
}

export function LiveBadge({
  label = "Live now",
  className
}: {
  label?: string;
  className?: string;
}) {
  return <span className={cn("live-badge", className)}>{label}</span>;
}

export function StoryCircle({ href, image, title, live = false }: { href: string; image?: string | null; title: string; live?: boolean }) {
  return (
    <Link href={href} className="group w-[76px] shrink-0 snap-start rounded-control text-center" aria-label={live ? `${title}, live now` : title}>
      <span className={cn("relative mx-auto block h-[68px] w-[68px] rounded-full p-[3px]", live ? "story-ring-live" : "story-ring")}>
        <AppImage src={image || "/stalls/stall-placeholder.png"} alt="" fallbackSrc="/stalls/stall-placeholder.png" className="h-full w-full !rounded-full" />
        {live ? <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-live px-1.5 text-[11px] font-bold leading-[18px] text-live-foreground">LIVE</span> : null}
      </span>
      <span className="mt-2 line-clamp-2 text-xs font-medium leading-4 text-foreground group-hover:text-primary">{title}</span>
    </Link>
  );
}

export function PremiumProductCard({
  href,
  image,
  title,
  price,
  compareAtPrice,
  vendorName,
  stock,
  action,
  id,
  className
}: {
  href: string;
  image?: string | null;
  title: string;
  price: number;
  compareAtPrice?: number;
  vendorName?: string;
  stock?: number;
  action?: ReactNode;
  id?: string;
  className?: string;
}) {
  const discount = compareAtPrice && compareAtPrice > price ? Math.round(((compareAtPrice - price) / compareAtPrice) * 100) : 0;
  const soldOut = stock !== undefined && stock <= 0;

  return (
    <article id={id} className={cn("app-card app-hover-lift flex flex-col overflow-hidden", className)}>
      <Link href={href} className="group flex flex-1 flex-col">
        <div className="relative aspect-square overflow-hidden bg-muted">
          <AppImage src={image || "/products/product-placeholder.png"} alt={title} className="absolute inset-0 h-full w-full !rounded-none" />
          {soldOut ? (
            <span className="absolute left-2.5 top-2.5 rounded-md bg-black/80 px-2 py-1 text-xs font-semibold text-white">Sold out</span>
          ) : discount ? (
            <span className="absolute left-2.5 top-2.5 rounded-md bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground">{discount}% off</span>
          ) : null}
        </div>
        <div className="flex flex-1 flex-col p-3">
          {vendorName ? <p className="truncate text-xs text-muted-foreground">{vendorName}</p> : null}
          <h3 className="line-clamp-2 text-sm font-semibold leading-5 text-foreground group-hover:text-primary">{title}</h3>
          <p className="mt-auto flex flex-wrap items-baseline gap-x-2 pt-2">
            <span className="text-base font-bold text-foreground">{formatPrice(price)}</span>
            {discount ? <span className="text-xs text-muted-foreground line-through">{formatPrice(compareAtPrice ?? 0)}</span> : null}
          </p>
          {stock !== undefined && stock > 0 && stock <= 5 ? <p className="mt-1 text-xs font-semibold text-warning">Only {stock} left</p> : null}
        </div>
      </Link>
      {action ? <div className="px-3 pb-3">{action}</div> : null}
    </article>
  );
}

export function ProductRail({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="text-lg font-bold text-foreground sm:text-xl">{title}</h2>
        {action}
      </div>
      <div className="app-no-scrollbar app-fade-x -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2 pr-10">{children}</div>
    </section>
  );
}

/** Header for a vendor's public profile and stall. */
export function VendorBoutiqueHeader({
  banner,
  logo,
  title,
  category,
  description,
  stats,
  actions,
  live = false,
  verified = false,
  preview = false
}: {
  banner?: string | null;
  logo?: string | null;
  title: string;
  category?: string;
  description?: string | null;
  stats?: Array<{ label: string; value: string | number }>;
  actions?: ReactNode;
  live?: boolean;
  verified?: boolean;
  /** Inside another page, so the shop name is not that page's main heading. */
  preview?: boolean;
}) {
  const Heading = preview ? "h3" : "h1";
  return (
    <section className="app-card overflow-hidden">
      <AppImage src={banner || "/stalls/stall-placeholder.png"} alt="" fallbackSrc="/stalls/stall-placeholder.png" priority className="h-32 w-full !rounded-none sm:h-52" />
      <div className="relative px-4 pb-5 sm:px-6 sm:pb-6">
        <div className="-mt-10 grid h-20 w-20 place-items-center overflow-hidden rounded-full border-4 border-card bg-secondary text-2xl font-bold text-secondary-foreground sm:-mt-12 sm:h-24 sm:w-24">
          {logo ? <AppImage src={logo} alt={`${title} logo`} fallbackSrc="/avatars/default-avatar.png" className="h-full w-full !rounded-full" /> : title.slice(0, 1).toUpperCase()}
        </div>
        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Heading className="break-words text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">{title}</Heading>
              {live ? <LiveBadge /> : null}
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {category ? <span>{category}</span> : null}
              {verified ? (
                <span className="inline-flex items-center gap-1 font-semibold text-success">
                  <BadgeCheck className="h-4 w-4" aria-hidden />
                  Verified seller
                </span>
              ) : null}
            </p>
            {description ? <p className="mt-3 max-w-2xl text-sm leading-6 text-foreground">{description}</p> : null}
            {stats?.length ? (
              <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                {stats.map((item) => (
                  <div key={item.label} className="flex items-baseline gap-1.5">
                    <dd className="text-base font-bold text-foreground">{item.value}</dd>
                    <dt className="text-sm text-muted-foreground">{item.label}</dt>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2 max-sm:[&>*]:flex-1">{actions}</div> : null}
        </div>
      </div>
    </section>
  );
}
