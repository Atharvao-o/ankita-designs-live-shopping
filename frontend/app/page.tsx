"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ShopperShell } from "@/components/layout/shopper-shell";
import { HomepageAdvertisementCarousel } from "@/components/marketplace/homepage-advertisement-carousel";
import { FeedCard, FeedSidebar, StoriesRow, useSocialShoppingData } from "@/components/social/social-shopping";
import { AppEmptyState } from "@/components/ui/app-primitives";

export default function Home() {
  const { posts, stalls, exhibitions, isLoading, isLoadingMore, hasMore, loadMore, error } = useSocialShoppingData(8);
  const [visibleCount, setVisibleCount] = useState(6);
  const loadTriggerRef = useRef<HTMLDivElement | null>(null);
  const visiblePosts = useMemo(() => posts.slice(0, visibleCount), [posts, visibleCount]);
  const hasHiddenPosts = visibleCount < posts.length;
  const canLoadMore = hasHiddenPosts || hasMore;

  const loadNextBatch = useCallback(() => {
    if (isLoading || isLoadingMore) return;
    if (hasHiddenPosts) {
      setVisibleCount((count) => Math.min(count + 5, posts.length));
      return;
    }
    if (hasMore) void loadMore();
  }, [hasHiddenPosts, hasMore, isLoading, isLoadingMore, loadMore, posts.length]);

  useEffect(() => {
    const target = loadTriggerRef.current;
    if (!target || !canLoadMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadNextBatch();
      },
      { rootMargin: "700px 0px" }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [canLoadMore, loadNextBatch, posts.length, visibleCount]);

  return (
    <ShopperShell>
      <h1 className="sr-only">Ankita Designs live shopping</h1>
      <div className="mx-auto grid max-w-[640px] justify-center gap-8 lg:max-w-none lg:grid-cols-[minmax(0,640px)_340px]">
        <div className="grid min-w-0 content-start gap-5">
          <HomepageAdvertisementCarousel />
          <StoriesRow stalls={stalls} exhibitions={exhibitions} />
          {isLoading ? (
            <div className="grid gap-5" role="status" aria-label="Loading feed">
              {Array.from({ length: 2 }).map((_, index) => <div key={index} className="app-skeleton h-[560px] rounded-card" />)}
            </div>
          ) : error ? (
            <AppEmptyState title="We couldn't load the feed" description={error} actionLabel="Try again" onAction={() => window.location.reload()} />
          ) : posts.length ? (
            <>
              {visiblePosts.map((post) => <FeedCard key={`${post.isRealPost ? "post" : "product"}-${post.id}`} post={post} />)}
              <div ref={loadTriggerRef} className="min-h-8">
                {canLoadMore ? <div className="app-skeleton h-64 rounded-card" role="status" aria-label="Loading more" /> : <p className="py-4 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>}
              </div>
            </>
          ) : (
            <AppEmptyState title="No products yet" description="Vendors are getting their stalls ready. Have a look at upcoming events in the meantime." actionHref="/exhibitions" actionLabel="See events" />
          )}
        </div>
        <FeedSidebar stalls={stalls} exhibitions={exhibitions} />
      </div>
    </ShopperShell>
  );
}
