"use client";

import { TriangleAlert } from "lucide-react";
import { AppEmptyState } from "@/components/ui/app-primitives";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="app-page grid place-items-center p-4">
      <h1 className="sr-only">Something went wrong</h1>
      <AppEmptyState icon={TriangleAlert} title="Something went wrong" description="Please try again. Your cart is safe." actionLabel="Try again" onAction={reset} />
    </main>
  );
}
