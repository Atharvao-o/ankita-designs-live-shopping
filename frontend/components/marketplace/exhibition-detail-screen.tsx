"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Store } from "lucide-react";
import { ShopperShell } from "@/components/layout/shopper-shell";
import { ExhibitionLiveCountdown } from "@/components/marketplace/live-timers";
import { FilterChips, SearchBar, formatEventDates } from "@/components/marketplace/marketplace-ui";
import { AppImage } from "@/components/ui/app-image";
import { AppEmptyState, LiveBadge } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { getExhibition, getStalls } from "@/lib/api";
import type { Exhibition, Stall } from "@/lib/types";

const filters = [["all", "All stalls"], ["live", "Live now"]] as const;

function StallCard({ stall }: { stall: Stall }) {
  const vendorName = stall.vendorName || stall.assignedVendorName || stall.name;
  const isLive = stall.liveStatus === "live" || stall.status === "live";
  const productCount = stall.productCount ?? 0;

  return (
    <article className="app-card app-hover-lift flex flex-col overflow-hidden">
      <Link href={`/stalls/${stall.id}/store`} className="group block">
        <div className="relative aspect-[16/9] bg-muted">
          <AppImage src={stall.bannerImage || stall.featuredImage || stall.image || "/stalls/stall-placeholder.png"} alt="" fallbackSrc="/stalls/stall-placeholder.png" className="absolute inset-0 h-full w-full !rounded-none" />
          {isLive ? <LiveBadge className="absolute left-3 top-3" /> : null}
        </div>
        <div className="px-4 pt-4">
          <h2 className="truncate text-lg font-bold text-foreground group-hover:text-primary">{vendorName}</h2>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            {[stall.category, `${productCount} ${productCount === 1 ? "product" : "products"}`, isLive && stall.viewerCount ? `${stall.viewerCount} watching` : ""].filter(Boolean).join(" · ")}
          </p>
          {stall.liveStatus === "break" ? <p className="mt-1 text-sm font-semibold text-warning">{stall.breakMessage || "Back soon, on a short break"}</p> : null}
        </div>
      </Link>
      <div className="mt-auto flex gap-2 p-4">
        {isLive ? <Link href={`/live/${stall.id}`} className={buttonStyles("primary", "flex-1")}>Watch live</Link> : null}
        <Link href={`/stalls/${stall.id}/store`} className={buttonStyles("secondary", "flex-1")}>Visit stall</Link>
      </div>
    </article>
  );
}

export function ExhibitionDetailScreen({ exhibitionId }: { exhibitionId: string }) {
  const [exhibition, setExhibition] = useState<Exhibition | null>(null);
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | "live">("all");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([getExhibition(exhibitionId), getStalls(exhibitionId)])
      .then(([exhibitionResponse, stallResponse]) => {
        if (!active) return;
        setExhibition(exhibitionResponse);
        // Shoppers only need stalls that have a vendor behind them.
        setStalls(stallResponse.filter((stall) => stall.assignedVendorId || stall.vendorId));
      })
      .catch(() => active && setError("It may have been removed, or the link is wrong."));
    return () => {
      active = false;
    };
  }, [exhibitionId]);

  const visibleStalls = useMemo(() => {
    const search = query.trim().toLowerCase();
    const isLive = (stall: Stall) => stall.liveStatus === "live" || stall.status === "live";
    return stalls
      .filter((stall) => (status === "all" || isLive(stall)) && [stall.vendorName, stall.assignedVendorName, stall.name, stall.category, stall.description].join(" ").toLowerCase().includes(search))
      .sort((a, b) => Number(isLive(b)) - Number(isLive(a)));
  }, [query, stalls, status]);

  if (!exhibition) {
    return (
      <ShopperShell back={{ href: "/exhibitions", label: "Events" }}>
        <h1 className="sr-only">Event</h1>
        {error ? (
          <AppEmptyState title="We couldn't open this event" description={error} actionHref="/exhibitions" actionLabel="See all events" />
        ) : (
          <div role="status" aria-label="Loading event" className="grid gap-5">
            <div className="app-skeleton h-48 rounded-card" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((item) => <div key={item} className="app-skeleton h-72 rounded-card" />)}</div>
          </div>
        )}
      </ShopperShell>
    );
  }

  const isEnded = exhibition.status === "ended";

  return (
    <ShopperShell back={{ href: "/exhibitions", label: "Events" }}>
      <section className="app-card overflow-hidden md:grid md:grid-cols-[1fr_1.1fr]">
        <div className="flex flex-col items-start p-5 sm:p-7 max-md:order-2">
          <ExhibitionLiveCountdown exhibition={exhibition} />
          <h1 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">{exhibition.title}</h1>
          {exhibition.description ? <p className="mt-3 text-base leading-7 text-muted-foreground">{exhibition.description}</p> : null}
          <p className="mt-4 text-sm font-semibold text-foreground">
            {formatEventDates(exhibition.startDate, exhibition.endDate)}
            <span className="font-normal text-muted-foreground"> · {stalls.length} {stalls.length === 1 ? "vendor" : "vendors"}</span>
          </p>
        </div>
        <AppImage src={exhibition.bannerImage || "/stalls/stall-placeholder.png"} alt="" fallbackSrc="/stalls/stall-placeholder.png" priority className="h-44 w-full !rounded-none md:h-full md:min-h-64" />
      </section>

      {isEnded ? (
        <AppEmptyState className="mt-5" icon={Store} title="This event has ended" description={exhibition.message || "Its stalls and live rooms are closed."} actionHref="/exhibitions" actionLabel="See other events" />
      ) : stalls.length ? (
        <>
          <div className="my-5 grid gap-3 md:grid-cols-[minmax(0,360px)_1fr] md:items-center">
            <SearchBar value={query} onChange={setQuery} placeholder="Search stalls" />
            <FilterChips label="Stall status" options={filters} value={status} onChange={setStatus} />
          </div>
          {visibleStalls.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{visibleStalls.map((stall) => <StallCard key={stall.id} stall={stall} />)}</div>
          ) : (
            <AppEmptyState icon={Store} title={status === "live" && !query ? "Nobody is live right now" : "No stalls match that"} actionLabel="Show all stalls" onAction={() => { setQuery(""); setStatus("all"); }} />
          )}
        </>
      ) : (
        <AppEmptyState icon={Store} title="Stalls are being set up" description="Vendors for this event will be announced soon." actionHref="/exhibitions" actionLabel="See other events" className="mt-5" />
      )}
    </ShopperShell>
  );
}
