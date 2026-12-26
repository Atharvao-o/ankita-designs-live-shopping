"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, ReceiptText } from "lucide-react";
import { ShopperShell } from "@/components/layout/shopper-shell";
import { AppEmptyState, AppLoadingState } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { useExpoStore } from "@/lib/cart-store";
import { formatDelivery, shortOrderId } from "@/lib/format";
import { formatPrice } from "@/lib/utils";

export function SuccessScreen() {
  const order = useExpoStore((state) => state.lastOrder);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted || !order) {
    return (
      <ShopperShell>
        <h1 className="sr-only">Order confirmation</h1>
        {mounted ? <AppEmptyState icon={ReceiptText} title="There's no recent order to show" description="You can find everything you've bought under your orders." actionHref="/orders" actionLabel="See your orders" /> : <AppLoadingState />}
      </ShopperShell>
    );
  }

  const orders = order.orders?.length ? order.orders : [order];
  const several = orders.length > 1;
  const rows = [
    ...(several
      ? orders.map((item) => [`${item.vendorName}, order ${shortOrderId(item.id)}`, formatPrice(item.totalAmount)])
      : [["Order number", shortOrderId(order.id)], ["Vendor", order.vendorName]]),
    ["Total", formatPrice(orders.reduce((sum, item) => sum + item.totalAmount, 0))],
    ["Payment", order.paymentStatus === "paid" ? "Paid" : "Not paid yet"],
    ["Arriving", formatDelivery(order.estimatedDelivery)]
  ];

  return (
    <ShopperShell>
      <section className="app-card mx-auto max-w-xl p-6 sm:p-8">
        <CheckCircle2 className="h-12 w-12 text-success" strokeWidth={1.6} aria-hidden />
        <h1 className="mt-4 text-3xl font-bold tracking-tight">Order placed</h1>
        <p className="mt-2 text-base leading-7 text-muted-foreground">Thank you. {several ? `You bought from ${orders.length} sellers, so this is ${orders.length} orders. Each one arrives and is paid for separately.` : `${order.vendorName} has your order and will pack it soon.`}</p>
        <ul className="mt-6 grid gap-2 border-t border-border pt-5 text-sm">
          {orders.flatMap((entry) => entry.items).map((item) => <li key={item.id ?? item.productId} className="font-semibold">{item.title} <span className="font-normal text-muted-foreground">× {item.quantity}</span></li>)}
        </ul>
        <dl className="mt-5 grid gap-2.5 border-t border-border pt-5 text-sm">
          {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}
        </dl>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <Link href="/orders" className={buttonStyles("primary")}>See your orders</Link>
          <Link href="/" className={buttonStyles("secondary")}>Keep shopping</Link>
        </div>
      </section>
    </ShopperShell>
  );
}
