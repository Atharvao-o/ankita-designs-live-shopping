"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag, X } from "lucide-react";
import { CartLine, OrderTotals, useCart } from "@/components/cart/cart-parts";
import { AppEmptyState, Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { useExpoStore } from "@/lib/cart-store";

export function CartDrawer() {
  const isOpen = useExpoStore((state) => state.isCartOpen);
  const closeCart = useExpoStore((state) => state.closeCart);
  const { cart, error, setQuantity, remove } = useCart(isOpen);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCart();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKeyDown);
      opener?.focus();
    };
  }, [closeCart, isOpen]);

  return (
    <AnimatePresence>
      {isOpen ? (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] bg-black/55" onClick={closeCart} aria-hidden />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Your cart"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="fixed inset-y-0 right-0 z-[90] flex h-[100dvh] w-full max-w-md flex-col border-l border-border bg-card text-foreground shadow-strong"
          >
            <div className="flex items-center justify-between border-b border-border py-2 pl-5 pr-3">
              <h2 className="text-lg font-bold">Your cart{cart.length ? ` (${cart.length})` : ""}</h2>
              <button ref={closeRef} type="button" onClick={closeCart} className="app-icon-button" aria-label="Close cart">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {error ? <Notice tone="error" className="mb-4">{error}</Notice> : null}
              {cart.length ? (
                <ul className="divide-y divide-border">
                  {cart.map((item) => (
                    <CartLine key={item.id} item={item} onQuantity={(quantity) => void setQuantity(item.id, quantity)} onRemove={() => void remove(item.id)} />
                  ))}
                </ul>
              ) : (
                <AppEmptyState icon={ShoppingBag} title="Your cart is empty" description="Add products from any stall and they will show up here." actionLabel="Keep shopping" onAction={closeCart} />
              )}
            </div>
            {cart.length ? (
              <div className="border-t border-border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
                <OrderTotals cart={cart} />
                <Link href="/checkout" onClick={closeCart} className={buttonStyles("primary", "mt-4 w-full")}>Checkout</Link>
              </div>
            ) : null}
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
