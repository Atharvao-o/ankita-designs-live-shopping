"use client";

import Link from "next/link";
import {
  BarChart3,
  Bell,
  Boxes,
  CalendarClock,
  CalendarDays,
  CreditCard,
  ExternalLink,
  FileText,
  GalleryHorizontal,
  LayoutDashboard,
  LogOut,
  Menu,
  Newspaper,
  Radio,
  ReceiptText,
  Store,
  UserRound,
  Users,
  X
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { VendorBottomNav } from "@/components/mobile/mobile-bottom-nav";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AppBrand } from "@/components/ui/app-primitives";
import { useExpoStore } from "@/lib/cart-store";
import { refreshUnread, useUnread } from "@/lib/notifications";
import { cn } from "@/lib/utils";

type WorkspaceRole = "admin" | "vendor";
type NavItem = { label: string; href: string; icon: LucideIcon; tourId?: string };

const navGroups: Record<WorkspaceRole, Array<{ title?: string; items: NavItem[] }>> = {
  admin: [
    { items: [{ label: "Overview", href: "/admin", icon: LayoutDashboard }, { label: "Notifications", href: "/admin/notifications", icon: Bell }] },
    {
      title: "Events",
      items: [
        { label: "Exhibitions", href: "/admin/exhibitions", icon: CalendarDays },
        { label: "Stalls", href: "/admin/stalls", icon: Store },
        { label: "Live slots", href: "/admin/live-slots", icon: CalendarClock }
      ]
    },
    {
      title: "Vendors",
      items: [
        { label: "Vendors", href: "/admin/vendors", icon: Users },
        { label: "Subscriptions", href: "/admin/subscriptions", icon: CreditCard },
        { label: "Products", href: "/admin/products", icon: Boxes },
        { label: "Posts", href: "/admin/feed", icon: Newspaper }
      ]
    },
    {
      title: "Business",
      items: [
        { label: "Orders", href: "/admin/orders", icon: ReceiptText, tourId: "admin-orders" },
        { label: "Banners", href: "/admin/advertisements", icon: GalleryHorizontal },
        { label: "Analytics", href: "/admin/analytics", icon: BarChart3, tourId: "admin-analytics" }
      ]
    }
  ],
  vendor: [
    { items: [{ label: "Overview", href: "/vendor", icon: LayoutDashboard }, { label: "Notifications", href: "/vendor/notifications", icon: Bell }] },
    {
      title: "Sell",
      items: [
        { label: "Go live", href: "/vendor/live", icon: Radio },
        { label: "Products", href: "/vendor/products", icon: Boxes },
        { label: "Orders", href: "/vendor/orders", icon: ReceiptText },
        { label: "Posts", href: "/vendor/posts", icon: Newspaper }
      ]
    },
    {
      title: "Events",
      items: [
        { label: "Exhibitions", href: "/vendor/exhibitions", icon: CalendarDays },
        { label: "Stall", href: "/vendor/stall", icon: Store },
        { label: "Live slots", href: "/vendor/live-slots", icon: CalendarClock }
      ]
    },
    {
      title: "Account",
      items: [
        { label: "Public profile", href: "/vendor/profile", icon: UserRound },
        { label: "Application", href: "/vendor/application", icon: FileText },
        { label: "Subscription", href: "/vendor/subscription", icon: CreditCard }
      ]
    }
  ]
};

const roleLabel: Record<WorkspaceRole, string> = { admin: "Admin", vendor: "Vendor dashboard" };

/** The one layout for every vendor and admin page. Each page supplies its own h1. */
export function RoleShell({ role, children }: { role: WorkspaceRole; children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const signedIn = useExpoStore((state) => state.currentUser?.role === role);
  const unread = useUnread((state) => state.unread);

  useEffect(() => {
    if (!signedIn) return;
    // Hidden tabs don't ask, so hundreds of open dashboards stay cheap.
    const check = () => {
      if (!document.hidden) void refreshUnread();
    };
    check();
    const timer = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [signedIn]);

  const menuRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!drawerOpen) return;
    const menuButton = menuRef.current;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      menuButton?.focus();
    };
  }, [drawerOpen]);

  return (
    <ProtectedRoute role={role}>
      <div className="app-page lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
        <WorkspaceSidebar role={role} className="sticky top-0 hidden h-screen lg:flex" />

        <div className="min-w-0">
          <header className="app-topbar sticky top-0 z-40 flex h-16 items-center gap-1 border-b px-2 sm:px-4 lg:hidden">
            <button ref={menuRef} type="button" onClick={() => setDrawerOpen(true)} className="app-icon-button" aria-label="Open menu" aria-expanded={drawerOpen}>
              <Menu className="h-5 w-5" aria-hidden />
            </button>
            <AppBrand compact context={roleLabel[role]} href={`/${role}`} className="flex-1" />
            <Link href={`/${role}/notifications`} className="app-icon-button relative" aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}>
              <Bell className="h-5 w-5" aria-hidden />
              <UnreadCount className="absolute right-0 top-0" />
            </Link>
            <ThemeToggle />
          </header>
          <main className={cn(role === "vendor" ? "pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-10" : "pb-10")}>{children}</main>
        </div>

        {drawerOpen ? (
          <div className="fixed inset-0 z-[90] lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="absolute inset-0 bg-black/55" onClick={() => setDrawerOpen(false)} aria-hidden />
            <WorkspaceSidebar role={role} onNavigate={() => setDrawerOpen(false)} className="relative flex h-full w-[min(86vw,300px)]" />
            <button ref={closeRef} type="button" onClick={() => setDrawerOpen(false)} className="app-icon-button absolute left-[min(86vw,300px)] top-2 ml-1.5 !bg-card" aria-label="Close menu">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        ) : null}

        {role === "vendor" ? <VendorBottomNav /> : null}
      </div>
    </ProtectedRoute>
  );
}

function UnreadCount({ className }: { className?: string }) {
  const unread = useUnread((state) => state.unread);
  return unread ? <span className={cn("grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-xs font-bold tabular-nums text-primary-foreground", className)}>{unread > 99 ? "99+" : unread}<span className="sr-only"> new</span></span> : null;
}

function WorkspaceSidebar({ role, onNavigate, className }: { role: WorkspaceRole; onNavigate?: () => void; className?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const currentUser = useExpoStore((state) => state.currentUser);
  const logout = useExpoStore((state) => state.logout);
  const linkClass = "flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-semibold transition-colors lg:min-h-10";

  return (
    <aside className={cn("flex-col border-r border-border bg-card", className)}>
      <div className="px-3 pt-3"><AppBrand compact context={roleLabel[role]} href={`/${role}`} className="px-2" /></div>
      <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-4" aria-label={roleLabel[role]}>
        {navGroups[role].map((group, index) => (
          <div key={group.title ?? index} className={cn("grid gap-0.5", index > 0 && "mt-4")}>
            {group.title ? <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.title}</p> : null}
            {group.items.map(({ href, label, icon: Icon, tourId }) => {
              const active = href === `/${role}` ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <Link key={href} href={href} data-tour-id={tourId} onClick={onNavigate} aria-current={active ? "page" : undefined} className={cn(linkClass, active ? "bg-secondary text-secondary-foreground" : "text-foreground hover:bg-muted")}>
                  <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "" : "text-muted-foreground")} aria-hidden />
                  {label}
                  {href.endsWith("/notifications") ? <UnreadCount className="ml-auto" /> : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-1">
          <p className="min-w-0 flex-1 truncate px-3 text-sm font-semibold text-foreground">{currentUser?.name}</p>
          <ThemeToggle />
        </div>
        <Link href="/" className={cn(linkClass, "text-foreground hover:bg-muted")}><ExternalLink className="h-[18px] w-[18px] text-muted-foreground" aria-hidden />View shop</Link>
        <button
          type="button"
          onClick={() => {
            logout();
            router.push("/login");
          }}
          className={cn(linkClass, "w-full text-foreground hover:bg-muted")}
        >
          <LogOut className="h-[18px] w-[18px] text-muted-foreground" aria-hidden />
          Log out
        </button>
      </div>
    </aside>
  );
}

/** Heading and spacing shared by vendor and admin pages. */
export function WorkspacePage({ title, description, action, children }: { title: string; description?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{title}</h1>
          {description ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p> : null}
        </div>
        {action ? <div className="flex flex-wrap gap-2 max-sm:w-full">{action}</div> : null}
      </div>
      {children}
    </div>
  );
}
