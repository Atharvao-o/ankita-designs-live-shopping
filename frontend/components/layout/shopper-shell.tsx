"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, CalendarDays, Compass, Home, LayoutDashboard, ReceiptText, ShoppingBag, UserRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { CartDrawer } from "@/components/cart/cart-drawer";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AppBrand } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { useExpoStore } from "@/lib/cart-store";
import { cn } from "@/lib/utils";

type NavItem = { label: string; href: string; icon: LucideIcon; match?: string[] };

const home: NavItem = { label: "Home", href: "/", icon: Home };
const explore: NavItem = { label: "Explore", href: "/explore", icon: Compass, match: ["/product/", "/p/", "/v/"] };
const events: NavItem = { label: "Events", href: "/exhibitions", icon: CalendarDays, match: ["/exhibition/", "/stalls/"] };
const orders: NavItem = { label: "Orders", href: "/orders", icon: ReceiptText };
const cart: NavItem = { label: "Cart", href: "/cart", icon: ShoppingBag, match: ["/checkout"] };
const profile: NavItem = { label: "Profile", href: "/profile", icon: UserRound, match: ["/settings", "/orders"] };

function isActive(pathname: string, item: NavItem) {
  if (item.href === "/") return pathname === "/";
  return pathname.startsWith(item.href) || Boolean(item.match?.some((prefix) => pathname.startsWith(prefix)));
}

/** The one layout for every shopper page: top bar, page content, bottom tabs on phones. */
export function ShopperShell({
  children,
  back,
  className
}: {
  children: React.ReactNode;
  back?: { href: string; label: string };
  className?: string;
}) {
  const pathname = usePathname();
  const openCart = useExpoStore((state) => state.openCart);
  const storedCount = useExpoStore((state) => state.cart.reduce((sum, item) => sum + item.quantity, 0));
  const storedUser = useExpoStore((state) => state.currentUser);
  // The store is restored from localStorage, so the server cannot know the user or cart yet.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const cartCount = mounted ? storedCount : 0;
  const user = mounted ? storedUser : null;
  const onCartPage = pathname === "/cart" || pathname === "/checkout";
  const workspace = user?.role === "vendor" || user?.role === "admin" ? `/${user.role}` : null;

  return (
    <div className="app-page pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-12">
      <header className="app-topbar sticky top-0 z-40 border-b">
        <div className="app-container flex h-16 items-center gap-2">
          <AppBrand compact context="Live shopping" className="mr-auto md:mr-6" />
          <nav className="mr-auto hidden items-center gap-1 md:flex" aria-label="Main">
            {[home, explore, events, orders].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(pathname, item) ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-control px-3.5 text-sm font-semibold transition-colors",
                  isActive(pathname, item) ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <ThemeToggle />
          {onCartPage ? null : (
            <button type="button" onClick={openCart} className="app-icon-button relative max-[379px]:!hidden" aria-label={`Open cart, ${cartCount} items`}>
              <ShoppingBag className="h-5 w-5" aria-hidden />
              {cartCount ? <CountBadge count={cartCount} /> : null}
            </button>
          )}
          {workspace ? (
            <Link href={workspace} className="app-icon-button" aria-label="Open your dashboard">
              <LayoutDashboard className="h-5 w-5" aria-hidden />
            </Link>
          ) : null}
          {user ? (
            <Link href="/profile" className="app-icon-button !hidden md:!inline-grid" aria-label="Your profile">
              <UserRound className="h-5 w-5" aria-hidden />
            </Link>
          ) : (
            <Link href="/login" className={buttonStyles("primary", "px-4")}>
              Log in
            </Link>
          )}
        </div>
      </header>

      <main className={cn("app-container py-4 sm:py-6", className)}>
        {back ? (
          <Link href={back.href} className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-2 rounded-control px-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {back.label}
          </Link>
        ) : null}
        {children}
      </main>

      <nav className="mobile-bottom-nav md:hidden" aria-label="Main">
        <div className="mx-auto grid max-w-lg grid-cols-5 gap-1">
          {[home, explore, events, cart, profile].map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("mobile-bottom-nav__item", active && "mobile-bottom-nav__item--active")}>
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden />
                  {item === cart && cartCount ? <CountBadge count={cartCount} /> : null}
                </span>
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
      <CartDrawer />
    </div>
  );
}

function CountBadge({ count }: { count: number }) {
  return (
    <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold leading-none text-primary-foreground">
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** Page title block used at the top of shopper pages. */
export function PageHeading({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
