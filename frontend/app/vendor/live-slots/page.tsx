"use client";

import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppEmptyState, AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, Field, fieldClass } from "@/components/ui/workspace";
import { ImageCropUpload } from "@/components/uploads/image-crop-upload";
import {
  cancelVendorLiveSlot,
  getExhibitions,
  getVendorLiveSlots,
  getVendorStall,
  requestVendorLiveSlot,
  submitVendorLiveSlotPaymentProof
} from "@/lib/api";
import type { Exhibition, LiveSlot, Stall } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { formatPrice } from "@/lib/utils";

export default function VendorLiveSlotsPage() {
  const [slots, setSlots] = useState<LiveSlot[]>([]);
  const [stall, setStall] = useState<Stall | null>(null);
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [form, setForm] = useState({
    title: "",
    startTime: "",
    endTime: "",
    slotType: "subscription",
    exhibitionId: "",
    price: "0"
  });
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [reference, setReference] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setIsLoading(true);
    setError("");
    try {
      const [slotResponse, stallResponse, exhibitionResponse] = await Promise.all([
        getVendorLiveSlots(),
        getVendorStall().catch(() => null),
        getExhibitions()
      ]);
      setSlots(slotResponse);
      setStall(stallResponse);
      setExhibitions(exhibitionResponse.filter((item) => item.status !== "ended" && item.status !== "cancelled"));
      setSelectedSlotId(slotResponse.find((item) => item.status === "requested")?.id ?? "");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load live slots.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const createSlot = async () => {
    if (!form.startTime || !form.endTime) {
      setError("Choose start and end time.");
      return;
    }
    setIsSubmitting("request");
    setMessage("");
    setError("");
    try {
      await requestVendorLiveSlot({
        title: form.title.trim() || undefined,
        startTime: new Date(form.startTime).toISOString(),
        endTime: new Date(form.endTime).toISOString(),
        slotType: form.slotType as "subscription" | "exhibition" | "paid_extra" | "admin_assigned",
        exhibitionId: form.exhibitionId || undefined,
        stallId: stall?.id,
        price: form.slotType === "paid_extra" ? Number(form.price || 0) : 0
      });
      setForm((current) => ({ ...current, title: "", startTime: "", endTime: "", price: "0" }));
      setMessage("Slot requested. We'll confirm it soon.");
      await load();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not request live slot.");
    } finally {
      setIsSubmitting("");
    }
  };

  const submitProof = async () => {
    if (!selectedSlotId || !proofUrl) {
      setError("Choose a slot and upload payment proof.");
      return;
    }
    setIsSubmitting("proof");
    setMessage("");
    setError("");
    try {
      await submitVendorLiveSlotPaymentProof(selectedSlotId, { paymentProofUrl: proofUrl, paymentReference: reference.trim() || undefined });
      setProofUrl("");
      setReference("");
      setMessage("Proof sent. We'll check it soon.");
      await load();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not submit proof.");
    } finally {
      setIsSubmitting("");
    }
  };

  const cancelSlot = async (slotId: string) => {
    setIsSubmitting(slotId);
    setMessage("");
    setError("");
    try {
      await cancelVendorLiveSlot(slotId);
      setMessage("Slot cancelled.");
      await load();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not cancel live slot.");
    } finally {
      setIsSubmitting("");
    }
  };

  const proofSlots = slots.filter((item) => item.status === "requested" && item.paymentStatus !== "not_required");

  return (
    <RoleShell role="vendor">
      <WorkspacePage title="Live slots" description="Book a time to go live. We confirm each slot before you can use it.">
        <ActionMessage message={message} error={error} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-label="Your slots" className="min-w-0">
            {isLoading ? (
              <AppLoadingState rows={3} />
            ) : slots.length ? (
              <ul className="app-card divide-y divide-border px-4 sm:px-5">
                {slots.map((slot) => (
                  <li key={slot.id} className="flex flex-wrap items-center gap-3 py-4">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-semibold">{slot.title || slot.stallName || "Live slot"}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{formatDate(slot.startTime, true)} to {formatDate(slot.endTime, true)}</p>
                      {slot.price ? <p className="mt-0.5 text-sm">{formatPrice(slot.price)} · {slot.paymentStatus.replaceAll("_", " ")}</p> : null}
                      {slot.rejectionReason ? <p className="mt-1 text-sm font-medium text-destructive">{slot.rejectionReason}</p> : null}
                    </div>
                    <AppStatusPill status={slot.status} />
                    {["requested", "rejected"].includes(slot.status) ? <button type="button" onClick={() => void cancelSlot(slot.id)} disabled={isSubmitting === slot.id} className={buttonStyles("ghost", "!px-3")} aria-label={`Cancel ${slot.title || "slot"}`}>Cancel</button> : null}
                  </li>
                ))}
              </ul>
            ) : error ? null : (
              <AppEmptyState icon={CalendarClock} title="No live slots yet" description="Ask for your first one with the form." />
            )}
          </section>

          <div className="grid gap-5">
            <form onSubmit={(event) => { event.preventDefault(); void createSlot(); }} className="app-card p-5">
              <h2 className="mb-4 text-lg font-bold">Request a slot</h2>
              <div className="grid gap-4">
                <Field label="Title"><input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Festive saree preview" className={fieldClass} /></Field>
                <Field label="Starts"><input type="datetime-local" value={form.startTime} onChange={(event) => setForm({ ...form, startTime: event.target.value })} className={fieldClass} /></Field>
                <Field label="Ends"><input type="datetime-local" value={form.endTime} onChange={(event) => setForm({ ...form, endTime: event.target.value })} className={fieldClass} /></Field>
                <Field label="Paid for by">
                  <select value={form.slotType} onChange={(event) => setForm({ ...form, slotType: event.target.value })} className={fieldClass}>
                    <option value="subscription">My plan</option>
                    <option value="exhibition">An exhibition</option>
                    <option value="paid_extra">A one-off payment</option>
                  </select>
                </Field>
                <Field label="Exhibition">
                  <select value={form.exhibitionId} onChange={(event) => setForm({ ...form, exhibitionId: event.target.value })} className={fieldClass}>
                    <option value="">None</option>
                    {exhibitions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select>
                </Field>
                {form.slotType === "paid_extra" ? <Field label="Price agreed (₹)"><input type="number" min="0" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} className={fieldClass} /></Field> : null}
                <button type="submit" disabled={isSubmitting === "request"} className={buttonStyles("primary")}>{isSubmitting === "request" ? "Sending…" : "Request slot"}</button>
              </div>
            </form>

            {proofSlots.length ? (
              <section className="app-card p-5">
                <h2 className="mb-4 text-lg font-bold">Send proof of payment</h2>
                <div className="grid gap-4">
                  <Field label="Slot">
                    <select value={selectedSlotId} onChange={(event) => setSelectedSlotId(event.target.value)} className={fieldClass}>
                      <option value="">Choose a slot</option>
                      {proofSlots.map((slot) => <option key={slot.id} value={slot.id}>{slot.title || formatDate(slot.startTime, true)}</option>)}
                    </select>
                  </Field>
                  <Field label="Payment reference"><input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="UPI or bank reference" className={fieldClass} /></Field>
                  <ImageCropUpload uploadType="live_slot_payment_proof" preset="package" label="Screenshot or receipt" value={proofUrl} onUploaded={setProofUrl} />
                  <button type="button" onClick={submitProof} disabled={isSubmitting === "proof"} className={buttonStyles("primary")}>{isSubmitting === "proof" ? "Sending…" : "Send proof"}</button>
                </div>
              </section>
            ) : null}
          </div>
        </div>
      </WorkspacePage>
    </RoleShell>
  );
}
