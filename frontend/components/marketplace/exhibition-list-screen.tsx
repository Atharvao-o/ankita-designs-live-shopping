"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import { PageHeading, ShopperShell } from "@/components/layout/shopper-shell";
import { ExhibitionCard, FilterChips, SearchBar } from "@/components/marketplace/marketplace-ui";
import { AppEmptyState } from "@/components/ui/app-primitives";
import { getExhibitions } from "@/lib/api";
import type { Exhibition } from "@/lib/types";

const filters = [["all", "All"], ["live", "Live now"], ["scheduled", "Upcoming"], ["ended", "Past"]] as const;
type StatusFilter = (typeof filters)[number][0];
const statusOrder = ["live", "paused", "scheduled", "ended"];

export function ExhibitionListScreen() {
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setSearch(params.get("search") || params.get("category") || "");
    const initialStatus = filters.find(([value]) => value === params.get("status"));
    if (initialStatus) setStatus(initialStatus[0]);

    let active = true;
    getExhibitions()
      .then((response) => {
        if (active) setExhibitions(response.filter((item) => item.status !== "draft" && item.status !== "cancelled"));
      })
      .catch((requestError) => {
        if (active) setError(requestError instanceof Error ? requestError.message : "Could not load events.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return exhibitions
      .filter((item) => (status === "all" || item.status === status) && [item.title, item.description, item.category].join(" ").toLowerCase().includes(query))
      .sort((a, b) => statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status));
  }, [exhibitions, search, status]);

  return (
    <ShopperShell>
      <PageHeading title="Events" description="Online exhibitions where vendors open stalls and sell live." />
      <div className="mb-5 grid gap-3 md:grid-cols-[minmax(0,360px)_1fr] md:items-center">
        <SearchBar value={search} onChange={setSearch} placeholder="Search events" />
        <FilterChips label="Event status" options={filters} value={status} onChange={setStatus} />
      </div>
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading events">
          {Array.from({ length: 6 }).map((_, index) => <div key={index} className="app-skeleton h-80 rounded-card" />)}
        </div>
      ) : error ? (
        <AppEmptyState title="We couldn't load events" description={error} actionLabel="Try again" onAction={() => window.location.reload()} />
      ) : visible.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((exhibition) => <ExhibitionCard key={exhibition.id} exhibition={exhibition} />)}
        </div>
      ) : exhibitions.length ? (
        <AppEmptyState icon={CalendarDays} title="No events match that" actionLabel="Show all events" onAction={() => { setSearch(""); setStatus("all"); }} />
      ) : (
        <AppEmptyState icon={CalendarDays} title="No events yet" description="New exhibitions will show up here. You can shop from vendors any time." actionHref="/explore" actionLabel="Explore products" />
      )}
    </ShopperShell>
  );
}
