"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Store } from "lucide-react";
import { ShopperShell } from "@/components/layout/shopper-shell";
import { FilterChips, SearchBar } from "@/components/marketplace/marketplace-ui";
import { useAddToCart } from "@/components/social/social-shopping";
import { AppEmptyState, Notice, PremiumProductCard, VendorBoutiqueHeader } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { getStall, getStallProducts } from "@/lib/api";
import type { Product, Stall } from "@/lib/types";

const filters = [["all", "All"], ["offers", "On offer"]] as const;

export function VendorStoreScreen({ stallId }: { stallId: string }) {
  const [stall, setStall] = useState<Stall | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "offers">("all");
  const [error, setError] = useState("");
  const [cartError, setCartError] = useState("");
  const { addToCart, addingId } = useAddToCart(setCartError);

  useEffect(() => {
    let active = true;
    Promise.all([getStall(stallId), getStallProducts(stallId)])
      .then(([stallResponse, productResponse]) => {
        if (!active) return;
        setStall(stallResponse);
        setProducts(productResponse.filter((product) => product.status === "active"));
      })
      .catch(() => active && setError("It may have closed, or the link is wrong."));
    return () => {
      active = false;
    };
  }, [stallId]);

  const isOffer = (product: Product) => Boolean(product.offerCode) || product.compareAtPrice > product.price;
  const visibleProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    return products.filter((product) => (filter === "all" || isOffer(product)) && [product.title, product.description, product.offerCode].join(" ").toLowerCase().includes(search));
  }, [filter, products, query]);

  const back = stall?.exhibitionId ? { href: `/exhibition/${stall.exhibitionId}`, label: stall.exhibitionTitle || "Event" } : { href: "/exhibitions", label: "Events" };

  if (!stall) {
    return (
      <ShopperShell back={back}>
        <h1 className="sr-only">Stall</h1>
        {error ? (
          <AppEmptyState icon={Store} title="We couldn't open this stall" description={error} actionHref="/exhibitions" actionLabel="See events" />
        ) : (
          <div role="status" aria-label="Loading stall" className="grid gap-6">
            <div className="app-skeleton h-80 rounded-card" />
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((item) => <div key={item} className="app-skeleton h-72 rounded-card" />)}</div>
          </div>
        )}
      </ShopperShell>
    );
  }

  const vendorName = stall.vendorName || stall.assignedVendorName || stall.name;
  const isLive = stall.liveStatus === "live" || stall.status === "live";
  const followers = stall.followerCount ?? 0;

  return (
    <ShopperShell back={back}>
      <VendorBoutiqueHeader
        banner={stall.bannerImage || stall.featuredImage || stall.image}
        logo={stall.vendorLogo}
        title={vendorName}
        category={stall.category}
        description={stall.description}
        live={isLive}
        verified={Boolean(stall.assignedVendorId || stall.vendorId)}
        stats={[
          { label: products.length === 1 ? "product" : "products", value: products.length },
          { label: followers === 1 ? "follower" : "followers", value: followers },
          ...(isLive ? [{ label: "watching", value: stall.viewerCount ?? 0 }] : [])
        ]}
        actions={
          isLive ? (
            <>
              <Link href={`/live/${stallId}`} className={buttonStyles("primary")}>Watch live</Link>
              <Link href={`/live/${stallId}?intent=best-price`} className={buttonStyles("secondary")}>Ask for best price</Link>
            </>
          ) : (
            <Link href={`/live/${stallId}`} className={buttonStyles("secondary")}>Open live room</Link>
          )
        }
      />
      {stall.liveStatus === "break" ? <Notice tone="warning" className="mt-4">{stall.breakMessage || "The vendor is on a short break. You can keep browsing."}</Notice> : null}
      {stall.deliveryArea ? <p className="mt-4 text-sm text-muted-foreground">Delivers to {stall.deliveryArea}</p> : null}

      <section className="mt-8">
        <h2 className="text-xl font-bold text-foreground">Products</h2>
        {cartError ? <Notice tone="error" className="mt-3">{cartError}</Notice> : null}
        {products.length ? (
          <>
            <div className="my-4 grid gap-3 md:grid-cols-[minmax(0,360px)_1fr] md:items-center">
              <SearchBar value={query} onChange={setQuery} placeholder="Search this stall" />
              {products.some(isOffer) ? <FilterChips label="Products" options={filters} value={filter} onChange={setFilter} /> : null}
            </div>
            {visibleProducts.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {visibleProducts.map((product) => (
                  <PremiumProductCard
                    key={product.id}
                    id={`product-${product.id}`}
                    href={`/product/${product.id}`}
                    image={product.images[0]}
                    title={product.title}
                    price={product.price}
                    compareAtPrice={product.compareAtPrice}
                    stock={product.stock}
                    action={
                      <button type="button" onClick={() => void addToCart(product, vendorName)} disabled={addingId === product.id || product.stock <= 0} className={buttonStyles("secondary", "w-full px-2")} aria-label={`Add ${product.title} to cart`}>
                        {product.stock <= 0 ? "Sold out" : addingId === product.id ? "Adding…" : "Add to cart"}
                      </button>
                    }
                  />
                ))}
              </div>
            ) : (
              <AppEmptyState title="Nothing matches that" actionLabel="Show all products" onAction={() => { setQuery(""); setFilter("all"); }} />
            )}
          </>
        ) : (
          <AppEmptyState className="mt-4" title="No products yet" description={`${vendorName} is still adding products to this stall.`} />
        )}
      </section>
    </ShopperShell>
  );
}
