"use client";

import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppEmptyState, AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, Field, fieldClass } from "@/components/ui/workspace";
import { approveAdminLiveSlot, cancelAdminLiveSlot, createAdminLiveSlot, getAdminLiveSlots, getAdminVendors, rejectAdminLiveSlot } from "@/lib/api";
import type { LiveSlot, Vendor } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { formatPrice } from "@/lib/utils";

export default function AdminLiveSlotsPage() {
  const [slots, setSlots] = useState<LiveSlot[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [status, setStatus] = useState("all");
  const [form, setForm] = useState({ vendorId: "", title: "", startTime: "", endTime: "" });
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setIsLoading(true);
    setError("");
    try {
      const [slotResponse, vendorResponse] = await Promise.all([getAdminLiveSlots({ status }), getAdminVendors()]);
      setSlots(slotResponse);
      setVendors(vendorResponse.filter((vendor) => vendor.status === "approved"));
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load live slots.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [status]);

  const replace = (slot: LiveSlot) => {
    setSlots((current) => current.map((item) => (item.id === slot.id ? slot : item)));
  };

  const runAction = async (label: string, action: () => Promise<LiveSlot>) => {
    setMessage("");
    setError("");
    try {
      replace(await action());
      setMessage(label);
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not update live slot.");
    }
  };

  const reject = (slotId: string) => {
    const reason = window.prompt("Why are you rejecting this? The vendor will see your message.");
    if (reason === null) return;
    if (!reason.trim()) {
      setError("Write a reason so the vendor knows what to fix.");
      return;
    }
    void runAction("Slot rejected.", () => rejectAdminLiveSlot(slotId, reason.trim()));
  };

  const createAssignedSlot = async () => {
    if (!form.vendorId || !form.startTime || !form.endTime) {
      setError("Choose a vendor, a start time and an end time.");
      return;
    }
    setIsSubmitting("create");
    setMessage("");
    setError("");
    try {
      const slot = await createAdminLiveSlot({
        vendorId: form.vendorId,
        title: form.title || "Live slot",
        startTime: new Date(form.startTime).toISOString(),
        endTime: new Date(form.endTime).toISOString(),
        slotType: "admin_assigned",
        price: 0
      });
      setSlots((current) => [slot, ...current]);
      setForm({ vendorId: "", title: "", startTime: "", endTime: "" });
      setMessage("Slot given to the vendor.");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not create live slot.");
    } finally {
      setIsSubmitting("");
    }
  };

  return (
    <RoleShell role="admin">
      <WorkspacePage
        title="Live slots"
        description="Confirm the times vendors ask for, or give them one."
        action={<select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status" className={`${fieldClass} !w-auto`}>
          <option value="all">All</option>
          <option value="requested">To review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
          <option value="cancelled">Cancelled</option>
          <option value="expired">Expired</option>
        </select>}
      >
        <ActionMessage message={message} error={error} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <section aria-label="Live slots" className="min-w-0">
            {isLoading ? (
              <AppLoadingState rows={3} />
            ) : slots.length ? (
              <ul className="app-card divide-y divide-border px-4 sm:px-5">
                {slots.map((slot) => (
                  <li key={slot.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4">
                    <div className="min-w-0 flex-1 basis-60 text-sm leading-6">
                      <h2 className="text-base font-semibold">{slot.vendorName ?? "Vendor"}</h2>
                      <p>{slot.title || "Live slot"}</p>
                      <p className="text-muted-foreground">{formatDate(slot.startTime, true)} to {formatDate(slot.endTime, true)}</p>
                      {slot.price ? <p className="text-muted-foreground">{formatPrice(slot.price)} · {slot.paymentStatus.replaceAll("_", " ")}</p> : null}
                      {slot.paymentProofUrl ? <a href={slot.paymentProofUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center font-semibold text-primary hover:underline">See proof of payment</a> : null}
                      {slot.rejectionReason ? <p className="font-medium text-destructive">{slot.rejectionReason}</p> : null}
                    </div>
                    <AppStatusPill status={slot.status} />
                    <div className="flex flex-wrap gap-2 max-sm:w-full">
                      {slot.status === "requested" ? (
                        <>
                          <button type="button" onClick={() => void runAction("Slot approved.", () => approveAdminLiveSlot(slot.id))} className={buttonStyles("primary", "!px-4")}>Approve</button>
                          <button type="button" onClick={() => reject(slot.id)} className={buttonStyles("danger", "!px-4")}>Reject</button>
                        </>
                      ) : slot.status === "approved" ? (
                        <button type="button" onClick={() => { if (window.confirm("Cancel this slot?")) void runAction("Slot cancelled.", () => cancelAdminLiveSlot(slot.id)); }} className={buttonStyles("danger", "!px-4")}>Cancel slot</button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : error ? null : (
              <AppEmptyState icon={CalendarClock} title={status === "all" ? "No live slots yet" : "None with this status"} />
            )}
          </section>
          <form onSubmit={(event) => { event.preventDefault(); void createAssignedSlot(); }} className="app-card p-5">
            <h2 className="mb-4 text-lg font-bold">Give a vendor a slot</h2>
            <div className="grid gap-4">
              <Field label="Vendor">
                <select value={form.vendorId} onChange={(event) => setForm({ ...form, vendorId: event.target.value })} className={fieldClass}>
                  <option value="">Choose a vendor</option>
                  {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.displayName}</option>)}
                </select>
              </Field>
              <Field label="Title"><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className={fieldClass} /></Field>
              <Field label="Starts"><input type="datetime-local" value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })} className={fieldClass} /></Field>
              <Field label="Ends"><input type="datetime-local" value={form.endTime} onChange={(event) => setForm({ ...form, endTime: event.target.value })} className={fieldClass} /></Field>
              <button type="submit" disabled={isSubmitting === "create"} className={buttonStyles("primary")}>{isSubmitting === "create" ? "Saving…" : "Give slot"}</button>
            </div>
          </form>
        </div>
      </WorkspacePage>
    </RoleShell>
  );
}
