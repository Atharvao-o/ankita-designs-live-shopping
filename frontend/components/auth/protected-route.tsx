"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useExpoStore } from "@/lib/cart-store";
import { UserRole } from "@/lib/types";
import { homeForRole } from "@/lib/role-routes";

export function ProtectedRoute({
  role,
  children
}: {
  role: UserRole;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const currentUser = useExpoStore((state) => state.currentUser);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) {
      return;
    }
    if (!currentUser) {
      router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (currentUser.role !== role) {
      router.replace(homeForRole(currentUser.role));
    }
  }, [currentUser, mounted, role, router]);

  if (!mounted || !currentUser || currentUser.role !== role) {
    return (
      <main className="app-page p-6" role="status" aria-label="Loading">
        <div className="app-skeleton h-16 rounded-card" />
        <div className="app-skeleton mt-6 h-72 rounded-card" />
      </main>
    );
  }

  return <>{children}</>;
}
