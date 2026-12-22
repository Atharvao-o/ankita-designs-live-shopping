"use client";

import { useEffect, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { AppImage } from "@/components/ui/app-image";
import { deleteCartItem, getCart, updateCartItem } from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";
import type { CartItem } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

/** Display only: the server works out the real total when the order is placed. */
export function cartTotals(cart: CartItem[]) {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = Math.min(100, subtotal);
  const delivery = subtotal > 0 ? 49 : 0;
  return { subtotal, discount, delivery, total: subtotal - discount + delivery };
}

/** Cart contents plus the actions that change it. Guests change the local cart, members the server's. */
export function useCart(active = true) {
  const cart = useExpoStore((state) => state.cart);
  const currentUser = useExpoStore((state) => state.currentUser);
  const setCartItems = useExpoStore((state) => state.setCartItems);
  const [error, setError] = useState("");
  // Cart lives in localStorage, so wait for the browser before showing it.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  useEffect(() => {
    if (!active || !currentUser) {
      setError("");
      return;
    }
    let current = true;
    getCart()
      .then((items) => {
        if (!current) return;
        setCartItems(items);
        setError("");
      })
      .catch((requestError) => {
        if (current) setError(requestError instanceof Error ? requestError.message : "Could not load cart.");
      });
    return () => {
      current = false;
    };
  }, [active, currentUser, setCartItems]);

  const setQuantity = async (productId: string, quantity: number) => {
    if (!currentUser) {
      useExpoStore.getState().updateQuantity(productId, quantity);
      return;
    }
    try {
      setCartItems(await updateCartItem(productId, quantity));
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not update cart.");
    }
  };

  const remove = async (productId: string) => {
    if (!currentUser) {
      useExpoStore.getState().removeFromCart(productId);
      return;
    }
    try {
      setCartItems(await deleteCartItem(productId));
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not remove item.");
    }
  };

  return { cart: ready ? cart : [], ready, error, setQuantity, remove, currentUser: ready ? currentUser : null };
}

export function CartLine({ item, onQuantity, onRemove }: { item: CartItem; onQuantity: (quantity: number) => void; onRemove: () => void }) {
  const button = "app-icon-button disabled:cursor-not-allowed disabled:text-muted-foreground";
  return (
    <li className="flex gap-3 py-4 first:pt-0 last:pb-0 sm:gap-4">
      <AppImage src={item.image} alt={item.title} className="h-20 w-20 shrink-0 !rounded-control bg-muted sm:h-24 sm:w-24" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="line-clamp-2 text-sm font-semibold leading-5 text-foreground sm:text-base">{item.title}</p>
          <p className="shrink-0 text-sm font-bold text-foreground sm:text-base">{formatPrice(item.price * item.quantity)}</p>
        </div>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">
          {item.vendorName}
          {item.quantity > 1 ? ` · ${formatPrice(item.price)} each` : ""}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-control border border-border bg-card">
            <button type="button" className={button} disabled={item.quantity <= 1} onClick={() => onQuantity(item.quantity - 1)} aria-label={`Decrease quantity of ${item.title}`}>
              <Minus className="h-4 w-4" aria-hidden />
            </button>
            <span className="min-w-7 text-center text-sm font-bold tabular-nums text-foreground" aria-live="polite">{item.quantity}</span>
            <button type="button" className={button} onClick={() => onQuantity(item.quantity + 1)} aria-label={`Increase quantity of ${item.title}`}>
              <Plus className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <button type="button" onClick={onRemove} className="app-icon-button text-muted-foreground hover:text-destructive" aria-label={`Remove ${item.title}`}>
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    </li>
  );
}

export function OrderTotals({ cart }: { cart: CartItem[] }) {
  const { subtotal, discount, delivery, total } = cartTotals(cart);
  const row = "flex justify-between gap-4 text-sm text-muted-foreground";
  return (
    <dl className="grid gap-2.5">
      <div className={row}><dt>Subtotal</dt><dd>{formatPrice(subtotal)}</dd></div>
      {discount ? <div className={row}><dt>Live offer (LIVE100)</dt><dd className="font-semibold text-success">−{formatPrice(discount)}</dd></div> : null}
      <div className={row}><dt>Delivery</dt><dd>{formatPrice(delivery)}</dd></div>
      <div className="flex justify-between gap-4 border-t border-border pt-3 text-lg font-bold text-foreground"><dt>Total</dt><dd>{formatPrice(total)}</dd></div>
    </dl>
  );
}
