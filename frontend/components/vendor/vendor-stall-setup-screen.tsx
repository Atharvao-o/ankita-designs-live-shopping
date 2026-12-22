"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Circle, Store } from "lucide-react";
import { getVendorDashboard, getVendorProducts, getVendorStall, isApiNotFoundError, updateVendorStall } from "@/lib/api";
import { Product, Stall, VendorDashboard } from "@/lib/types";
import { buttonStyles } from "@/components/ui/button";
import { AppEmptyState, AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { ActionMessage, Field, SectionTitle, fieldClass } from "@/components/ui/workspace";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { ImageCropUpload } from "@/components/uploads/image-crop-upload";

export function VendorStallSetupScreen() {
  const [dashboard, setDashboard] = useState<VendorDashboard | null>(null);
  const [stall, setStall] = useState<Stall | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [bannerImage, setBannerImage] = useState("");
  const [vendorLogo, setVendorLogo] = useState("");
  const [deliveryArea, setDeliveryArea] = useState("");
  const [breakMessage, setBreakMessage] = useState("We're on a short break. Leave us a message.");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const vendorApproved = dashboard?.vendor.status === "approved";
  const activeProducts = products.filter((product) => product.status === "active").length;
  const hasStallBanner = hasUploadedBrandAsset(bannerImage || stall?.bannerImage);
  const hasVendorLogo = hasUploadedBrandAsset(vendorLogo || stall?.vendorLogo);
  const canOpenLive = Boolean(stall && vendorApproved && activeProducts >= 2 && hasStallBanner && hasVendorLogo);

  const applyStall = (value: Stall) => {
    setStall(value);
    setName(value.name || "");
    setCategory(value.category || "");
    setDescription(value.description || "");
    setBannerImage(value.bannerImage || "");
    setVendorLogo(value.vendorLogo || "");
    setDeliveryArea(value.deliveryArea || "");
    setBreakMessage(value.breakMessage || "We're on a short break. Leave us a message.");
  };

  const load = async () => {
    setLoading(true);
    try {
      const [dashboardResponse, stallResponse, productResponse] = await Promise.all([
        getVendorDashboard(),
        getVendorStall().catch((stallError) => {
          if (isApiNotFoundError(stallError)) return null;
          throw stallError;
        }),
        getVendorProducts().catch(() => [])
      ]);
      setDashboard(dashboardResponse);
      if (stallResponse) applyStall(stallResponse);
      setProducts(productResponse);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load your stall.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const saveStall = async (liveStatus?: "break" | "offline" | "busy") => {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await updateVendorStall({
        name,
        category,
        description,
        bannerImage,
        vendorLogo,
        deliveryArea,
        breakMessage,
        ...(liveStatus ? { liveStatus } : {})
      });
      applyStall(response);
      setMessage(liveStatus === "break" ? "You're on a break." : liveStatus === "offline" ? "Your stall is offline." : "Stall saved.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not save your stall.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <RoleShell role="vendor">
      <WorkspacePage title="Stall" description={stall?.exhibitionTitle ? `In ${stall.exhibitionTitle}` : undefined} action={stall ? <Link href={`/stalls/${stall.id}/store`} className={buttonStyles("secondary")}>View stall</Link> : null}>
        <ActionMessage message={message} error={error} />
        {loading ? (
          <AppLoadingState rows={3} />
        ) : !stall && error ? null : !stall ? (
          <AppEmptyState
            icon={Store}
            title={vendorApproved ? "You don't have a stall yet" : "Your account isn't approved yet"}
            description={vendorApproved ? "Ask to join an exhibition. We'll give you a stall once you're accepted." : "You can ask for a stall once we've approved your application."}
            actionHref={vendorApproved ? "/vendor/exhibitions" : "/vendor"}
            actionLabel={vendorApproved ? "See exhibitions" : "Back to overview"}
          />
        ) : (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
            <form onSubmit={(event) => { event.preventDefault(); void saveStall(); }} className="app-card grid gap-5 p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Stall name"><input value={name} onChange={(event) => setName(event.target.value)} className={fieldClass} /></Field>
                <Field label="Category"><input value={category} onChange={(event) => setCategory(event.target.value)} className={fieldClass} /></Field>
                <Field label="Description" className="sm:col-span-2"><textarea value={description} onChange={(event) => setDescription(event.target.value)} className={`${fieldClass} min-h-28`} placeholder="What you sell and what's on offer" /></Field>
                <Field label="Where you deliver" className="sm:col-span-2"><input value={deliveryArea} onChange={(event) => setDeliveryArea(event.target.value)} placeholder="All of India" className={fieldClass} /></Field>
              </div>
              <ImageCropUpload uploadType="stall_banner" preset="banner" value={bannerImage} label="Banner" onUploaded={setBannerImage} />
              <ImageCropUpload uploadType="vendor_logo" preset="logo" value={vendorLogo} label="Logo" onUploaded={setVendorLogo} />
              <button type="submit" disabled={saving} className={buttonStyles("primary", "sm:justify-self-start")}>{saving ? "Saving…" : "Save stall"}</button>
            </form>

            <div className="grid gap-5">
              <section className="app-card p-5">
                <SectionTitle title={canOpenLive ? "Ready to go live" : "Before you can go live"} />
                <ul className="grid gap-3 text-sm">
                  {([["Banner added", hasStallBanner], ["Logo added", hasVendorLogo], ["At least 2 products added", activeProducts >= 2]] as const).map(([label, done]) => (
                    <li key={label} className="flex items-center gap-3">
                      {done ? <CheckCircle2 className="h-5 w-5 text-success" aria-hidden /> : <Circle className="h-5 w-5 text-muted-foreground" aria-hidden />}
                      <span className={done ? "text-muted-foreground" : "font-semibold"}>{label}<span className="sr-only">{done ? ", done" : ", not done"}</span></span>
                    </li>
                  ))}
                </ul>
                {canOpenLive ? <Link href="/vendor/live" className={buttonStyles("primary", "mt-5 w-full")}>Go live</Link> : activeProducts < 2 ? <Link href="/vendor/products" className={buttonStyles("secondary", "mt-5 w-full")}>Add products</Link> : null}
              </section>
              <section className="app-card p-5">
                <SectionTitle title="Taking a break?" action={<AppStatusPill status={stall.liveStatus || "offline"} />} />
                <Field label="Message for shoppers"><input value={breakMessage} onChange={(event) => setBreakMessage(event.target.value)} className={fieldClass} /></Field>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" disabled={saving} onClick={() => void saveStall("break")} className={buttonStyles("secondary")}>Take a break</button>
                  <button type="button" disabled={saving} onClick={() => void saveStall("offline")} className={buttonStyles("ghost")}>Go offline</button>
                </div>
              </section>
            </div>
          </div>
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

function hasUploadedBrandAsset(value?: string | null) {
  const normalized = value?.trim() ?? "";
  return Boolean(normalized) && !normalized.includes("stall-placeholder");
}
