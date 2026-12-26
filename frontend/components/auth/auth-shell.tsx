"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AppBrand } from "@/components/ui/app-primitives";
import { cn } from "@/lib/utils";

export const authInputClass = "app-input min-h-12 w-full px-4 text-base text-foreground";
export const authLinkClass = "inline-flex min-h-11 items-center font-semibold text-primary underline-offset-4 hover:underline";

/** Layout for every login and sign-up page. */
export function AuthShell({ title, description, children, wide = false }: { title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="app-page flex flex-col">
      <header className="app-container flex h-16 items-center justify-between">
        <AppBrand compact />
        <ThemeToggle />
      </header>
      <main className={cn("mx-auto w-full flex-1 px-4 pb-16 pt-4 sm:pt-10", wide ? "max-w-2xl" : "max-w-md")}>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">{title}</h1>
        {description ? <p className="mt-2 text-base leading-7 text-muted-foreground">{description}</p> : null}
        <div className="app-card mt-6 p-5 sm:p-7">{children}</div>
      </main>
    </div>
  );
}

export function AuthField({ label, hint, required, className, children }: { label: string; hint?: string; required?: boolean; className?: string; children: ReactNode }) {
  return (
    <label className={cn("grid gap-1.5 text-sm font-semibold text-foreground", className)}>
      <span>
        {label}
        {required ? <span className="text-primary" aria-hidden> *</span> : null}
        {hint ? <span className="font-normal text-muted-foreground"> ({hint})</span> : null}
      </span>
      {children}
    </label>
  );
}

export function AuthFooter({ children }: { children: ReactNode }) {
  return <div className="mt-6 grid justify-items-center border-t border-border pt-4 text-center text-sm text-muted-foreground">{children}</div>;
}

/** Links between the login and sign-up pages keep the page to return to afterwards. */
export function AuthTextLink({ href, className = authLinkClass, children, ...props }: { href: string; className?: string; children: ReactNode; "data-tour-id"?: string }) {
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => setNext(safeNextPath()), []);
  return <Link {...props} href={next ? `${href}${href.includes("?") ? "&" : "?"}next=${encodeURIComponent(next)}` : href} className={className}>{children}</Link>;
}

/** The page to return to after login. Only paths on this site are allowed. */
export function safeNextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next) return null;
  const url = new URL(next, window.location.origin);
  return url.origin === window.location.origin ? `${url.pathname}${url.search}` : null;
}
