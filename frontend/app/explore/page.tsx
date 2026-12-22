"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { PageHeading, ShopperShell } from "@/components/layout/shopper-shell";
import { SearchBar } from "@/components/marketplace/marketplace-ui";
import { ExploreGrid, useSocialShoppingData } from "@/components/social/social-shopping";
import { AppEmptyState } from "@/components/ui/app-primitives";
import { cn } from "@/lib/utils";

const categories = ["Saree", "Kurti", "Jewellery", "White Metal", "Pooja Material", "Home Decor", "Food Products", "Cosmetics"];

export default function ExplorePage() {
  return (
    <ShopperShell>
      <PageHeading title="Explore" description="Products and posts from every vendor." />
      <Suspense fallback={<GridSkeleton />}>
        <ExploreContent />
      </Suspense>
    </ShopperShell>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4" role="status" aria-label="Loading products">
      {Array.from({ length: 8 }).map((_, index) => <div key={index} className="app-skeleton aspect-[3/4] rounded-card" />)}
    </div>
  );
}

function ExploreContent() {
  const category = useSearchParams().get("category")?.trim() || "";
  const [search, setSearch] = useState("");
  const { posts, isLoading, error } = useSocialShoppingData(60);

  const filteredPosts = useMemo(() => {
    const terms = [search, category].map((value) => value.trim().toLowerCase()).filter(Boolean);
    return posts.filter((post) => {
      const text = [post.vendorName, post.caption, post.stall?.category, post.product?.title, post.product?.description].filter(Boolean).join(" ").toLowerCase();
      return terms.every((term) => text.includes(term));
    });
  }, [category, posts, search]);

  return (
    <>
      <SearchBar value={search} onChange={setSearch} placeholder="Search products and vendors" className="max-w-xl" />
      <nav className="app-no-scrollbar app-fade-x -mx-1 mb-5 mt-3 flex gap-2 overflow-x-auto px-1 py-1 pr-10" aria-label="Categories">
        {["", ...categories].map((item) => {
          const active = item.toLowerCase() === category.toLowerCase();
          return (
            <Link
              key={item || "all"}
              href={item ? `/explore?category=${encodeURIComponent(item)}` : "/explore"}
              scroll={false}
              aria-current={active ? "true" : undefined}
              className={cn("inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold", active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:border-primary")}
            >
              {item || "All"}
            </Link>
          );
        })}
      </nav>
      {isLoading ? (
        <GridSkeleton />
      ) : error ? (
        <AppEmptyState title="We couldn't load products" description={error} actionLabel="Try again" onAction={() => window.location.reload()} />
      ) : filteredPosts.length ? (
        <ExploreGrid posts={filteredPosts} />
      ) : (
        <AppEmptyState title={search || category ? "Nothing matches that" : "No products yet"} description={search || category ? "Try a different word or category." : "Products appear here as vendors add them."} />
      )}
    </>
  );
}
