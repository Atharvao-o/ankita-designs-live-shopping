"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boxes, LayoutDashboard, Radio, ReceiptText, Store } from "lucide-react";
import { cn } from "@/lib/utils";

const vendorItems = [
  { label: "Overview", href: "/vendor", icon: LayoutDashboard },
  { label: "Go live", href: "/vendor/live", icon: Radio },
  { label: "Products", href: "/vendor/products", icon: Boxes },
  { label: "Orders", href: "/vendor/orders", icon: ReceiptText },
  { label: "Stall", href: "/vendor/stall", icon: Store }
];

export function VendorBottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Vendor shortcuts" className="mobile-bottom-nav lg:hidden">
      <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
        {vendorItems.map(({ label, href, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn("mobile-bottom-nav__item", active && "mobile-bottom-nav__item--active")}>
              <Icon className="h-5 w-5" aria-hidden />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
