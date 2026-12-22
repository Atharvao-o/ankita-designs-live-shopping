"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { CartLine, OrderTotals, useCart } from "@/components/cart/cart-parts";
import { PageHeading, ShopperShell } from "@/components/layout/shopper-shell";
import { AppEmptyState, AppLoadingState, Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";

export default function CartPage() {
  const { cart, ready, error, setQuantity, remove } = useCart();

  return (
    <ShopperShell>
      <PageHeading title="Your cart" />
      {error ? <Notice tone="error" className="mb-4">{error}</Notice> : null}
      {!ready ? (
        <AppLoadingState />
      ) : cart.length ? (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <ul className="app-card divide-y divide-border p-4 sm:p-6">
            {cart.map((item) => (
              <CartLine key={item.id} item={item} onQuantity={(quantity) => void setQuantity(item.id, quantity)} onRemove={() => void remove(item.id)} />
            ))}
          </ul>
          <aside className="app-card p-5 lg:sticky lg:top-24">
            <h2 className="mb-4 text-lg font-bold">Order summary</h2>
            <OrderTotals cart={cart} />
            <Link href="/checkout" className={buttonStyles("primary", "mt-5 min-h-12 w-full")}>Checkout</Link>
          </aside>
        </div>
      ) : (
        <AppEmptyState icon={ShoppingBag} title="Your cart is empty" description="Add products from any stall and they will show up here." actionHref="/explore" actionLabel="Explore products" />
      )}
    </ShopperShell>
  );
}
