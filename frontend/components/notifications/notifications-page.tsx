"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell, CircleCheck, CircleX, FileText, Newspaper, ReceiptText, Store } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppEmptyState, AppLoadingState } from "@/components/ui/app-primitives";
import { getNotifications } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { clearUnread, useUnread } from "@/lib/notifications";
import type { AppNotification } from "@/lib/types";
import { cn } from "@/lib/utils";

const icons: Record<string, LucideIcon> = { order: ReceiptText, approval: CircleCheck, declined: CircleX, stall: Store, application: FileText, post: Newspaper };

const emptyText = {
  admin: "New orders, vendor applications and posts to review show up here.",
  vendor: "New orders, approvals and your stall setup link show up here."
};

export function NotificationsPage({ role }: { role: "admin" | "vendor" }) {
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState("");
  const unread = useUnread((state) => state.unread);

  const load = useCallback(async () => {
    try {
      const latest = await getNotifications();
      // Opening the page marks everything as read, so keep "New" on what arrived during this visit.
      setItems((current) => {
        const stillNew = new Set(current?.filter((item) => item.isNew).map((item) => item.id));
        return latest.map((item) => ({ ...item, isNew: item.isNew || stillNew.has(item.id) }));
      });
      setError("");
      if (latest.some((item) => item.isNew)) await clearUnread();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load your notifications.");
    }
  }, []);

  return (
    <RoleShell role={role}>
      <WorkspacePage title="Notifications">
        <LoadOnChange load={load} trigger={unread} />
        {items?.length ? (
          <ul className="app-card max-w-3xl divide-y divide-border overflow-hidden">
            {items.map((item) => {
              const Icon = icons[item.kind] ?? Bell;
              return (
                <li key={item.id}>
                  <Link href={item.href} className={cn("flex gap-3 p-4 transition-colors hover:bg-muted sm:gap-4 sm:px-5", item.isNew && "bg-secondary/40")}>
                    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block break-words text-sm leading-5 text-foreground", item.isNew ? "font-bold" : "font-medium")}>{item.title}</span>
                      {item.body ? <span className="mt-0.5 block break-words text-sm leading-5 text-muted-foreground">{item.body}</span> : null}
                      <span className="mt-1 block text-xs text-muted-foreground">{formatDate(item.createdAt, true)}</span>
                    </span>
                    {item.isNew ? <span className="h-fit shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">New</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : error ? (
          <AppEmptyState title="We couldn't load your notifications" description={error} actionLabel="Try again" onAction={() => void load()} />
        ) : items ? (
          <AppEmptyState icon={Bell} title="Nothing yet" description={emptyText[role]} />
        ) : (
          <AppLoadingState rows={4} />
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

/** Sits inside RoleShell, so nothing loads until the login check has passed. */
function LoadOnChange({ load, trigger }: { load: () => Promise<void>; trigger: number }) {
  useEffect(() => {
    void load();
  }, [load, trigger]);
  return null;
}
