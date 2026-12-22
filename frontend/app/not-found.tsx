"use client";

import { SearchX } from "lucide-react";
import { ShopperShell } from "@/components/layout/shopper-shell";
import { AppEmptyState } from "@/components/ui/app-primitives";

export default function NotFound() {
  return (
    <ShopperShell>
      <h1 className="sr-only">Page not found</h1>
      <AppEmptyState icon={SearchX} title="We can't find that page" description="The link may be old, or the page has moved." actionHref="/" actionLabel="Go to home" />
    </ShopperShell>
  );
}
