"use client";

import { useEffect, useState } from "react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppLoadingState, AppStatusPill, Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, Field, fieldClass } from "@/components/ui/workspace";
import { getVendorApplication, resubmitVendorApplication, type VendorApplicationUpdatePayload } from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";
import { formatDate } from "@/lib/format";
import type { Vendor } from "@/lib/types";

type ApplicationForm = {
  ownerName: string;
  businessName: string;
  businessCategory: string;
  businessDescription: string;
  phone: string;
  instagram: string;
  website: string;
  whatsapp: string;
  gstNumber: string;
  fssaiNumber: string;
  panNumber: string;
  upiId: string;
  bankAccountNumber: string;
  ifsc: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  productCategories: string;
};

const emptyForm: ApplicationForm = {
  ownerName: "",
  businessName: "",
  businessCategory: "",
  businessDescription: "",
  phone: "",
  instagram: "",
  website: "",
  whatsapp: "",
  gstNumber: "",
  fssaiNumber: "",
  panNumber: "",
  upiId: "",
  bankAccountNumber: "",
  ifsc: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  productCategories: ""
};

function formFromApplication(vendor: Vendor): ApplicationForm {
  return {
    ownerName: vendor.ownerName || "",
    businessName: vendor.businessName || "",
    businessCategory: vendor.businessCategory || "",
    businessDescription: vendor.businessDescription || "",
    phone: vendor.phone || "",
    instagram: vendor.instagram || "",
    website: vendor.website || "",
    whatsapp: vendor.whatsapp || "",
    gstNumber: vendor.gstNumber || "",
    fssaiNumber: vendor.fssaiNumber || "",
    panNumber: vendor.panNumber || "",
    upiId: vendor.upiId || "",
    bankAccountNumber: vendor.bankAccountNumber || "",
    ifsc: vendor.ifsc || "",
    address: vendor.address || "",
    city: vendor.city || "",
    state: vendor.state || "",
    pincode: vendor.pincode || "",
    productCategories: vendor.productCategories?.join(", ") || vendor.businessCategory || ""
  };
}

export function VendorApplicationScreen() {
  const currentUser = useExpoStore((state) => state.currentUser);
  const authToken = useExpoStore((state) => state.authToken);
  const setCurrentUser = useExpoStore((state) => state.setCurrentUser);
  const [application, setApplication] = useState<Vendor | null>(null);
  const [form, setForm] = useState<ApplicationForm>(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    getVendorApplication()
      .then((response) => {
        if (!active) return;
        setApplication(response);
        setForm(formFromApplication(response));
      })
      .catch((errorValue) => {
        if (active) setError(errorValue instanceof Error ? errorValue.message : "Could not load your application.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateField = <K extends keyof ApplicationForm>(key: K, value: ApplicationForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const resubmit = async () => {
    setError("");
    setMessage("");
    const required = [form.ownerName, form.businessName, form.businessCategory, form.businessDescription, form.phone];
    if (required.some((value) => !value.trim())) {
      setError("Fill in your name, business name, category, description and phone.");
      return;
    }
    if ([form.instagram, form.website].filter(Boolean).some((value) => !/^https?:\/\//i.test(value))) {
      setError("Instagram and website links must start with http:// or https://.");
      return;
    }

    const payload: VendorApplicationUpdatePayload = {
      ownerName: form.ownerName.trim(),
      businessName: form.businessName.trim(),
      businessCategory: form.businessCategory.trim(),
      businessDescription: form.businessDescription.trim(),
      phone: form.phone.trim(),
      instagram: form.instagram.trim(),
      website: form.website.trim(),
      whatsapp: form.whatsapp.trim(),
      gstNumber: form.gstNumber.trim(),
      fssaiNumber: form.fssaiNumber.trim(),
      panNumber: form.panNumber.trim(),
      upiId: form.upiId.trim(),
      bankAccountNumber: form.bankAccountNumber.trim(),
      ifsc: form.ifsc.trim(),
      address: form.address.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
      productCategories: form.productCategories
        .split(",")
        .map((category) => category.trim())
        .filter(Boolean)
    };

    setIsSubmitting(true);
    try {
      const updated = await resubmitVendorApplication(payload);
      setApplication(updated);
      setForm(formFromApplication(updated));
      if (currentUser) setCurrentUser(currentUser, authToken, updated);
      setMessage("Sent. We'll review your changes soon.");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not send your application.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const canEdit = application?.status === "changes_requested";

  return (
    <RoleShell role="vendor">
      <WorkspacePage title="Your application" description={canEdit ? "Correct your details, then send them back to us." : "You can only edit this if we ask you for changes."} action={application ? <AppStatusPill status={application.status} /> : null}>
        <ActionMessage message={message} error={error} />
        {isLoading ? (
          <AppLoadingState rows={3} />
        ) : application ? (
          <div className="max-w-4xl">
            {canEdit ? (
              <Notice tone="warning" className="mb-5">
                <span className="whitespace-pre-wrap">{application.correctionReason || "Please check your details and correct anything that's wrong."}</span>
                {application.correctionRequestedAt ? <span className="block font-normal">Asked on {formatDate(application.correctionRequestedAt)}</span> : null}
              </Notice>
            ) : null}
            <form onSubmit={(event) => { event.preventDefault(); void resubmit(); }} className="app-card p-5 sm:p-6">
              <fieldset disabled={!canEdit} className="grid gap-6">
              <section className="border-b border-border pb-6">
                <h2 className="mb-4 text-lg font-bold">Business</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Owner's name"><input value={form.ownerName} onChange={(event) => updateField("ownerName", event.target.value)} required className={fieldClass} /></Field>
                <Field label="Business name"><input value={form.businessName} onChange={(event) => updateField("businessName", event.target.value)} required className={fieldClass} /></Field>
                <Field label="Category"><input value={form.businessCategory} onChange={(event) => updateField("businessCategory", event.target.value)} required className={fieldClass} /></Field>
                <Field label="What you sell"><input value={form.productCategories} onChange={(event) => updateField("productCategories", event.target.value)} placeholder="Sarees, jewellery, decor" className={fieldClass} /></Field>
                <Field label="About your business" className="sm:col-span-2"><textarea value={form.businessDescription} onChange={(event) => updateField("businessDescription", event.target.value)} required className={`${fieldClass} min-h-28`} /></Field>
                </div>
              </section>
              <section className="border-b border-border pb-6">
                <h2 className="mb-4 text-lg font-bold">Contact</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Email (verified)"><input value={application.email || ""} disabled className={fieldClass} /></Field>
                <Field label="Phone"><input value={form.phone} onChange={(event) => updateField("phone", event.target.value.replace(/\D/g, "").slice(0, 15))} required inputMode="numeric" className={fieldClass} /></Field>
                <Field label="WhatsApp"><input value={form.whatsapp} onChange={(event) => updateField("whatsapp", event.target.value)} className={fieldClass} /></Field>
                <Field label="Instagram link"><input value={form.instagram} onChange={(event) => updateField("instagram", event.target.value)} placeholder="https://instagram.com/yourshop" className={fieldClass} /></Field>
                <Field label="Website" className="sm:col-span-2"><input value={form.website} onChange={(event) => updateField("website", event.target.value)} placeholder="https://" className={fieldClass} /></Field>
                </div>
              </section>
              <section className="border-b border-border pb-6">
                <h2 className="mb-4 text-lg font-bold">Address</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Address" className="sm:col-span-2"><textarea value={form.address} onChange={(event) => updateField("address", event.target.value)} className={`${fieldClass} min-h-28`} /></Field>
                <Field label="City"><input value={form.city} onChange={(event) => updateField("city", event.target.value)} className={fieldClass} /></Field>
                <Field label="State"><input value={form.state} onChange={(event) => updateField("state", event.target.value)} className={fieldClass} /></Field>
                <Field label="PIN code"><input value={form.pincode} onChange={(event) => updateField("pincode", event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" className={fieldClass} /></Field>
                </div>
              </section>
              <section className="border-b border-border pb-6">
                <h2 className="mb-4 text-lg font-bold">Registration and payouts</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                <Field label="GST number"><input value={form.gstNumber} onChange={(event) => updateField("gstNumber", event.target.value.toUpperCase())} className={fieldClass} /></Field>
                <Field label="PAN number"><input value={form.panNumber} onChange={(event) => updateField("panNumber", event.target.value.toUpperCase())} className={fieldClass} /></Field>
                <Field label="FSSAI number"><input value={form.fssaiNumber} onChange={(event) => updateField("fssaiNumber", event.target.value)} className={fieldClass} /></Field>
                <Field label="UPI ID"><input value={form.upiId} onChange={(event) => updateField("upiId", event.target.value)} className={fieldClass} /></Field>
                <Field label="Bank account"><input value={form.bankAccountNumber} onChange={(event) => updateField("bankAccountNumber", event.target.value.replace(/\D/g, ""))} inputMode="numeric" className={fieldClass} /></Field>
                <Field label="IFSC"><input value={form.ifsc} onChange={(event) => updateField("ifsc", event.target.value.toUpperCase())} className={fieldClass} /></Field>
                </div>
              </section>
              </fieldset>
              {canEdit ? <button type="submit" disabled={isSubmitting} className={buttonStyles("primary", "mt-6 max-sm:w-full")}>{isSubmitting ? "Sending…" : "Send corrected application"}</button> : null}
            </form>
          </div>
        ) : null}
      </WorkspacePage>
    </RoleShell>
  );
}
