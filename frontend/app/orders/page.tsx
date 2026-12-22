"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ReceiptText } from "lucide-react";
import { PageHeading, ShopperShell } from "@/components/layout/shopper-shell";
import { AppEmptyState, AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { getUserOrders } from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";
import { formatDate, formatDelivery, shortOrderId } from "@/lib/format";
import type { Order } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

export default function OrdersPage() {
  const currentUser = useExpoStore((state) => state.currentUser);
  const [mounted, setMounted] = useState(false);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    getUserOrders()
      .then((response) => active && setOrders([...response].sort((a, b) => b.createdAt.localeCompare(a.createdAt))))
      .catch((errorValue) => active && setError(errorValue instanceof Error ? errorValue.message : "Could not load your orders."));
    return () => {
      active = false;
    };
  }, [currentUser]);

  return (
    <ShopperShell>
      <PageHeading title="Your orders" />
      {mounted && !currentUser ? (
        <AppEmptyState icon={ReceiptText} title="Log in to see your orders" actionHref="/login?next=/orders" actionLabel="Log in" />
      ) : error ? (
        <AppEmptyState title="We couldn't load your orders" description={error} actionLabel="Try again" onAction={() => window.location.reload()} />
      ) : !orders ? (
        <AppLoadingState />
      ) : orders.length ? (
        <ul className="grid gap-4">
          {orders.map((order) => <OrderCard key={order.id} order={order} />)}
        </ul>
      ) : (
        <AppEmptyState icon={ReceiptText} title="No orders yet" description="When you buy something, you can follow the delivery here." actionHref="/explore" actionLabel="Explore products" />
      )}
    </ShopperShell>
  );
}

function OrderCard({ order }: { order: Order }) {
  const isClosed = order.orderStatus === "cancelled" || order.orderStatus === "delivered" || order.orderStatus === "fulfilled";
  return (
    <li className="app-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-foreground">Order {shortOrderId(order.id)}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{formatDate(order.createdAt)} · {order.vendorName}</p>
        </div>
        <AppStatusPill status={order.orderStatus} />
      </div>
      <ul className="mt-4 grid gap-1.5 border-t border-border pt-4 text-sm">
        {order.items.map((item) => (
          <li key={item.id ?? item.productId} className="flex items-center justify-between gap-4">
            <Link href={`/product/${item.productId}`} className="min-w-0 py-1.5 font-medium text-foreground hover:text-primary">{item.title} <span className="text-muted-foreground">× {item.quantity}</span></Link>
            <span className="shrink-0">{formatPrice(item.totalPrice)}</span>
          </li>
        ))}
        <li className="mt-1 flex justify-between gap-4 text-base font-bold"><span>Total</span><span>{formatPrice(order.totalAmount)}</span></li>
      </ul>
      <dl className="mt-4 grid gap-2 border-t border-border pt-4 text-sm sm:grid-cols-3">
        <Detail label="Payment" value={order.paymentStatus === "paid" ? "Paid" : order.paymentStatus === "failed" ? "Failed" : "Not paid yet"} />
        {isClosed ? null : <Detail label="Arriving" value={formatDelivery(order.estimatedDelivery)} />}
        {order.trackingNumber ? <Detail label="Tracking number" value={order.trackingNumber} /> : null}
        {order.shippingAddress ? <Detail label="Delivering to" value={order.shippingAddress} /> : null}
      </dl>
    </li>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-muted-foreground">{label}</dt><dd className="mt-0.5 break-words font-semibold text-foreground">{value}</dd></div>;
}
