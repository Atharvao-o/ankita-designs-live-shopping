"use client";

import { useEffect, useMemo, useState } from "react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, Field, SectionTitle, fieldClass } from "@/components/ui/workspace";
import { ImageCropUpload } from "@/components/uploads/image-crop-upload";
import { getVendorSubscription, requestVendorSubscription, submitVendorSubscriptionPaymentProof } from "@/lib/api";
import type { SubscriptionPlan, VendorSubscriptionState } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { formatPrice } from "@/lib/utils";

export default function VendorSubscriptionPage() {
  const [state, setState] = useState<VendorSubscriptionState | null>(null);
  const [selectedSubscriptionId, setSelectedSubscriptionId] = useState("");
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
      const response = await getVendorSubscription();
      setState(response);
      setSelectedSubscriptionId(response.latestSubscription?.id ?? "");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load subscription details.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const selectableSubscriptions = useMemo(
    () => (state?.history ?? []).filter((item) => ["pending_payment", "rejected"].includes(item.status)),
    [state?.history]
  );

  const requestPlan = async (plan: SubscriptionPlan) => {
    setIsSubmitting(plan.id);
    setMessage("");
    setError("");
    try {
      const subscription = await requestVendorSubscription(plan.id);
      setMessage(`${plan.name} requested. Pay, then send us the proof below.`);
      setSelectedSubscriptionId(subscription.id);
      await load();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not request this plan.");
    } finally {
      setIsSubmitting("");
    }
  };

  const submitProof = async () => {
    if (!selectedSubscriptionId || !proofUrl) {
      setError("Choose a plan and add your proof of payment.");
      return;
    }
    setIsSubmitting("proof");
    setMessage("");
    setError("");
    try {
      await submitVendorSubscriptionPaymentProof({
        subscriptionId: selectedSubscriptionId,
        paymentProofUrl: proofUrl,
        paymentReference: reference.trim() || undefined
      });
      setProofUrl("");
      setReference("");
      setMessage("Proof sent. Your plan starts once we've checked it.");
      await load();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not submit payment proof.");
    } finally {
      setIsSubmitting("");
    }
  };

  const current = state?.currentSubscription ?? null;

  return (
    <RoleShell role="vendor">
      <WorkspacePage title="Subscription" description="Choose a plan, pay, then send us proof. Your plan starts once we've checked it.">
        <ActionMessage message={message} error={error} />
        {isLoading && !state ? (
          <AppLoadingState rows={3} />
        ) : !state ? null : (
          <div className="grid gap-5">
            <section className="app-card flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <h2 className="text-sm text-muted-foreground">Your plan</h2>
                <p className="mt-0.5 text-xl font-bold">{current?.plan?.name ?? "No plan yet"}</p>
                {current ? <p className="text-sm text-muted-foreground">Active until {formatDate(current.endsAt) || "further notice"}</p> : null}
              </div>
              {current ? <AppStatusPill status={current.status} /> : null}
            </section>

            <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
              {(state.plans).map((plan) => {
                const isCurrent = current?.planId === plan.id;
                return (
                  <li key={plan.id} className="app-card flex flex-col p-5">
                    <h2 className="text-lg font-bold">{plan.name}</h2>
                    <p className="mt-1 text-2xl font-bold">{formatPrice(plan.price)}</p>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{plan.description}</p>
                    <ul className="mb-5 mt-4 grid gap-1.5 text-sm">
                      <li>{limitLabel(plan.productLimit)} products</li>
                      <li>{limitLabel(plan.postLimit)} posts</li>
                      <li>{limitLabel(plan.liveSlotLimit)} live slots</li>
                      <li>{plan.analyticsEnabled ? "Full analytics" : "Basic reports"}</li>
                    </ul>
                    <button type="button" onClick={() => void requestPlan(plan)} disabled={Boolean(isSubmitting) || isCurrent} className={buttonStyles("secondary", "mt-auto")} aria-label={isCurrent ? `${plan.name} is your plan` : `Choose ${plan.name}`}>{isCurrent ? "Your plan" : isSubmitting === plan.id ? "Requesting…" : "Choose plan"}</button>
                  </li>
                );
              })}
            </ul>

            <div className="grid items-start gap-5 lg:grid-cols-2">
              {selectableSubscriptions.length ? (
                <section className="app-card p-5">
                  <SectionTitle title="Send proof of payment" />
                  <div className="grid gap-4">
                    <Field label="Plan">
                      <select value={selectedSubscriptionId} onChange={(event) => setSelectedSubscriptionId(event.target.value)} className={fieldClass}>
                        <option value="">Choose a plan</option>
                        {selectableSubscriptions.map((item) => <option key={item.id} value={item.id}>{item.plan?.name ?? "Plan"}</option>)}
                      </select>
                    </Field>
                    <Field label="Payment reference"><input value={reference} onChange={(event) => setReference(event.target.value)} placeholder="UPI or bank reference" className={fieldClass} /></Field>
                    <ImageCropUpload uploadType="subscription_payment_proof" preset="package" label="Screenshot or receipt" value={proofUrl} onUploaded={setProofUrl} />
                    <button type="button" onClick={submitProof} disabled={isSubmitting === "proof"} className={buttonStyles("primary")}>{isSubmitting === "proof" ? "Sending…" : "Send proof"}</button>
                  </div>
                </section>
              ) : null}
              {state?.history?.length ? (
                <section className="app-card p-5">
                  <SectionTitle title="History" />
                  <ul className="divide-y divide-border">
                    {state.history.slice(0, 5).map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-3 py-3 text-sm"><span className="font-semibold">{item.plan?.name ?? "Plan"}</span><AppStatusPill status={item.status} /></li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          </div>
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

function limitLabel(value?: number | null) {
  return value === null || value === undefined || value >= 9000 ? "Unlimited" : String(value);
}
