"use client";

import { useEffect, useState } from "react";
import { Boxes } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppImage } from "@/components/ui/app-image";
import { AppEmptyState, AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, fieldClass } from "@/components/ui/workspace";
import { getAdminProducts, updateAdminProductModeration } from "@/lib/api";
import type { AdminProductModerationItem } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProductModerationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadProducts = async () => {
    setIsLoading(true);
    setError("");
    try {
      setProducts(await getAdminProducts());
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load products.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadProducts();
  }, []);

  const setStatus = async (product: AdminProductModerationItem, status: "active" | "inactive") => {
    setMessage("");
    setError("");
    try {
      const updated = await updateAdminProductModeration(product.id, { status });
      setProducts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setMessage(status === "active" ? "The product is on sale again." : "The product is hidden from shoppers.");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not update product.");
    }
  };

  const visible = products.filter((product) => `${product.title} ${product.vendorName ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <RoleShell role="admin">
      <WorkspacePage title="Products" description="Hide anything that shouldn't be on sale. Vendors manage their own prices and stock." action={<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search products or vendors" placeholder="Search products or vendors" className={cn(fieldClass, "sm:!w-72")} />}>
        <ActionMessage message={message} error={error} />
        {isLoading ? (
          <AppLoadingState rows={4} />
        ) : visible.length ? (
          <ul className="app-card divide-y divide-border px-4 sm:px-5">
            {visible.map((product) => {
              const isActive = product.status === "active";
              return (
                <li key={product.id} className="flex items-center gap-3 py-3 sm:gap-4">
                  <AppImage src={product.images[0] || "/products/product-placeholder.png"} alt="" className="h-14 w-14 shrink-0 !rounded-control bg-muted" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold leading-5">{product.title}</p>
                    <p className="mt-0.5 text-muted-foreground">{product.vendorName || "Unknown vendor"}</p>
                    <p className="mt-0.5">{formatPrice(product.price)} <span className="text-muted-foreground">· {product.stock ? `${product.stock} in stock` : "Sold out"}</span></p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 max-sm:flex-col max-sm:items-end">
                    <AppStatusPill status={isActive ? "on sale" : "hidden"} />
                    <button type="button" onClick={() => void setStatus(product, isActive ? "inactive" : "active")} className={buttonStyles("secondary", "!px-4")} aria-label={`${isActive ? "Hide" : "Show"} ${product.title}`}>{isActive ? "Hide" : "Show"}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : error ? null : (
          <AppEmptyState icon={Boxes} title={search ? "Nothing matches that" : "No products yet"} />
        )}
      </WorkspacePage>
    </RoleShell>
  );
}
