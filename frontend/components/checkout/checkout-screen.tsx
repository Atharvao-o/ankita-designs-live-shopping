"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShoppingBag } from "lucide-react";
import { OrderTotals, cartTotals, useCart } from "@/components/cart/cart-parts";
import { PageHeading, ShopperShell } from "@/components/layout/shopper-shell";
import { AppImage } from "@/components/ui/app-image";
import { AppEmptyState, AppLoadingState, Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ApiRequestError, createOrder, getCart } from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";
import { cn, formatPrice } from "@/lib/utils";

const paymentMethods = [["UPI", "UPI"], ["Card", "Card"], ["Net Banking", "Net banking"], ["COD", "Cash on delivery"]] as const;

export function CheckoutScreen() {
  const router = useRouter();
  const { cart, ready, error: cartError, currentUser } = useCart();
  const clearCart = useExpoStore((state) => state.clearCart);
  const setLastOrder = useExpoStore((state) => state.setLastOrder);
  const [paymentMethod, setPaymentMethod] = useState<string>("UPI");
  const [shippingAddress, setShippingAddress] = useState("");
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const back = { href: "/cart", label: "Cart" };

  if (!ready || !currentUser || !cart.length) {
    return (
      <ShopperShell back={back}>
        <PageHeading title="Checkout" />
        {processing || !ready ? (
          <AppLoadingState />
        ) : !currentUser ? (
          <div className="app-card mx-auto max-w-lg p-6 text-center sm:p-8">
            <h2 className="text-xl font-bold">Log in to place your order</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Your cart stays as it is. We need an account so you can track the delivery.</p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              <Link href="/login?next=/checkout" className={buttonStyles("primary")}>Log in</Link>
              <Link href="/register?role=user&next=/checkout" className={buttonStyles("secondary")}>Create an account</Link>
            </div>
          </div>
        ) : (
          <>
            {cartError ? <Notice tone="error" className="mb-4">{cartError}</Notice> : null}
            <AppEmptyState icon={ShoppingBag} title="Your cart is empty" description="Add a product before you check out." actionHref="/explore" actionLabel="Explore products" />
          </>
        )}
      </ShopperShell>
    );
  }

  const placeOrder = async () => {
    if (!shippingAddress.trim()) {
      setError("Enter a delivery address to place your order.");
      document.getElementById("shipping-address")?.focus();
      return;
    }
    setProcessing(true);
    setError("");
    try {
      const order = await createOrder({
        items: cart,
        payment_method: paymentMethod,
        total_amount: cartTotals(cart).total,
        shipping_address: shippingAddress.trim()
      });
      setLastOrder(order);
      clearCart();
      router.push("/success");
    } catch (requestError) {
      if (requestError instanceof ApiRequestError && requestError.code === "TOTAL_CHANGED") {
        await getCart().then(useExpoStore.getState().setCartItems, () => undefined);
      }
      setError(requestError instanceof Error ? requestError.message : "Could not place your order.");
      setProcessing(false);
    }
  };

  return (
    <ShopperShell back={back}>
      <PageHeading title="Checkout" />
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void placeOrder();
        }}
        className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]"
      >
        <div className="grid gap-5">
          <section className="app-card p-5 sm:p-6">
            <h2 className="text-lg font-bold">Deliver to</h2>
            <p className="mt-1 text-sm text-muted-foreground">{currentUser.name} · {currentUser.phone || currentUser.email}</p>
            <label htmlFor="shipping-address" className="mt-4 block text-sm font-semibold">Delivery address</label>
            <textarea
              id="shipping-address"
              value={shippingAddress}
              onChange={(event) => setShippingAddress(event.target.value)}
              autoComplete="street-address"
              aria-invalid={Boolean(error) && !shippingAddress.trim()}
              placeholder="Flat or house number, street, area, city, state and PIN code"
              className="app-input mt-1.5 min-h-28 w-full px-4 py-3 text-base"
            />
          </section>
          <section className="app-card p-5 sm:p-6">
            <h2 id="payment-heading" className="text-lg font-bold">How would you like to pay?</h2>
            <div role="radiogroup" aria-labelledby="payment-heading" className="mt-4 grid gap-2 sm:grid-cols-2">
              {paymentMethods.map(([value, label]) => (
                <label key={value} className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-control border px-4 text-sm font-semibold", paymentMethod === value ? "border-primary bg-secondary text-secondary-foreground" : "border-border hover:border-primary")}>
                  <input type="radio" name="payment" value={value} checked={paymentMethod === value} onChange={() => setPaymentMethod(value)} className="h-4 w-4" />
                  {label}
                </label>
              ))}
            </div>
            <Notice className="mt-4">{paymentMethod === "COD" ? "Pay when your order arrives." : "Online payment isn't available yet. Your order will be saved as not paid."}</Notice>
          </section>
        </div>
        <aside className="app-card p-5 sm:p-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-bold">Order summary</h2>
          <ul className="my-4 grid gap-3">
            {cart.map((item) => (
              <li key={item.id} className="flex items-center gap-3">
                <AppImage src={item.image} alt="" className="h-14 w-14 shrink-0 !rounded-control bg-muted" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-semibold leading-5">{item.title}</span>
                  <span className="text-sm text-muted-foreground">Qty {item.quantity}</span>
                </span>
                <span className="text-sm font-semibold">{formatPrice(item.price * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="border-t border-border pt-4"><OrderTotals cart={cart} /></div>
          {error || cartError ? <Notice tone="error" className="mt-4">{error || cartError}</Notice> : null}
          <button type="submit" disabled={processing} className={buttonStyles("primary", "mt-5 min-h-12 w-full")}>{processing ? "Placing order…" : "Place order"}</button>
        </aside>
      </form>
    </ShopperShell>
  );
}
