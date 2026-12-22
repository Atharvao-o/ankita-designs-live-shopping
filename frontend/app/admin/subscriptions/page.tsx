"use client";

import { useEffect, useState } from "react";
import { CreditCard } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppEmptyState, AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, fieldClass } from "@/components/ui/workspace";
import { approveAdminSubscription, cancelAdminSubscription, getAdminSubscriptions, rejectAdminSubscription } from "@/lib/api";
import type { VendorSubscription } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

export default function AdminSubscriptionsPage() {
  const [subscriptions, setSubscriptions] = useState<VendorSubscription[]>([]);
  const [status, setStatus] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setIsLoading(true);
    setError("");
    try {
      setSubscriptions(await getAdminSubscriptions({ status }));
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load subscriptions.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [status]);

  const replace = (item: VendorSubscription) => {
    setSubscriptions((current) => current.map((subscription) => (subscription.id === item.id ? item : subscription)));
  };

  const runAction = async (label: string, action: () => Promise<VendorSubscription>) => {
    setMessage("");
    setError("");
    try {
      replace(await action());
      setMessage(label);
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not update subscription.");
    }
  };

  const reject = (subscriptionId: string) => {
    const reason = window.prompt("Why are you rejecting this? The vendor will see your message.");
    if (reason === null) return;
    if (!reason.trim()) {
      setError("Write a reason so the vendor knows what to fix.");
      return;
    }
    void runAction("Plan rejected.", () => rejectAdminSubscription(subscriptionId, reason.trim()));
  };

  return (
    <RoleShell role="admin">
      <WorkspacePage
        title="Subscriptions"
        description="Check the proof of payment before you approve a plan."
        action={<select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status" className={`${fieldClass} !w-auto`}>
          <option value="all">All</option>
          <option value="pending_payment">Pending payment</option>
          <option value="active">Active</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
          <option value="expired">Expired</option>
        </select>}
      >
        <ActionMessage message={message} error={error} />
        {isLoading ? (
          <AppLoadingState rows={3} />
        ) : subscriptions.length ? (
          <ul className="app-card divide-y divide-border px-4 sm:px-5">
            {subscriptions.map((subscription) => (
              <li key={subscription.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
                <div className="min-w-0 flex-1 basis-60 text-sm leading-6">
                  <h2 className="text-base font-semibold">{subscription.vendorName ?? "Vendor"}</h2>
                  <p className="text-muted-foreground">{subscription.plan?.name ?? "Plan"} · {formatPrice(subscription.plan?.price ?? 0)}</p>
                  <p className="text-muted-foreground">{subscription.paymentReference ? `Reference ${subscription.paymentReference}` : "No payment reference yet"}</p>
                  {subscription.paymentProofUrl ? <a href={subscription.paymentProofUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center font-semibold text-primary hover:underline">See proof of payment</a> : null}
                  {subscription.rejectionReason ? <p className="font-medium text-destructive">{subscription.rejectionReason}</p> : null}
                </div>
                <AppStatusPill status={subscription.status} />
                <div className="flex flex-wrap gap-2 max-sm:w-full">
                  {["active", "cancelled", "expired"].includes(subscription.status) ? null : <button type="button" onClick={() => void runAction("Plan approved.", () => approveAdminSubscription(subscription.id))} className={buttonStyles("primary", "!px-4")}>Approve</button>}
                  {["active", "rejected", "cancelled", "expired"].includes(subscription.status) ? null : <button type="button" onClick={() => reject(subscription.id)} className={buttonStyles("danger", "!px-4")}>Reject</button>}
                  {subscription.status === "active" ? <button type="button" onClick={() => { if (window.confirm(`Cancel ${subscription.vendorName ?? "this vendor"}'s plan?`)) void runAction("Plan cancelled.", () => cancelAdminSubscription(subscription.id)); }} className={buttonStyles("danger", "!px-4")}>Cancel plan</button> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : error ? null : (
          <AppEmptyState icon={CreditCard} title={status === "all" ? "No subscriptions yet" : "None with this status"} />
        )}
      </WorkspacePage>
    </RoleShell>
  );
}
