"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ImageCropUpload } from "@/components/uploads/image-crop-upload";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppLoadingState, VendorBoutiqueHeader } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, Field, fieldClass } from "@/components/ui/workspace";
import { getVendorOwnProfile, updateVendorOwnProfile } from "@/lib/api";
import type { VendorPublicProfile } from "@/lib/types";

type ProfileForm = {
  displayName: string;
  slug: string;
  bio: string;
  category: string;
  profileImageUrl: string;
  bannerImageUrl: string;
  websiteUrl: string;
  instagramUrl: string;
  whatsapp: string;
  isPublic: boolean;
};

const emptyForm: ProfileForm = {
  displayName: "",
  slug: "",
  bio: "",
  category: "",
  profileImageUrl: "",
  bannerImageUrl: "",
  websiteUrl: "",
  instagramUrl: "",
  whatsapp: "",
  isPublic: true
};

function formFromProfile(profile: VendorPublicProfile): ProfileForm {
  return {
    displayName: profile.displayName || "",
    slug: profile.slug || "",
    bio: profile.bio || "",
    category: profile.category || "",
    profileImageUrl: profile.profileImageUrl || "",
    bannerImageUrl: profile.bannerImageUrl || "",
    websiteUrl: profile.websiteUrl || "",
    instagramUrl: profile.instagramUrl || "",
    whatsapp: profile.whatsapp || "",
    isPublic: profile.isPublic
  };
}

export default function VendorProfilePage() {
  const [profile, setProfile] = useState<VendorPublicProfile | null>(null);
  const [form, setForm] = useState<ProfileForm>(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getVendorOwnProfile()
      .then((response) => {
        if (!active) return;
        setProfile(response);
        setForm(formFromProfile(response));
      })
      .catch((errorValue) => {
        if (active) setError(errorValue instanceof Error ? errorValue.message : "Could not load profile.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateField = <K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const saveProfile = async () => {
    setIsSaving(true);
    setMessage("");
    setError("");
    try {
      const updated = await updateVendorOwnProfile(form);
      setProfile(updated);
      setForm(formFromProfile(updated));
      setMessage("Profile saved.");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not save profile.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <RoleShell role="vendor">
      <WorkspacePage
        title="Public profile"
        description="This is what shoppers see. Your bank, GST and PAN details are never shown."
        action={profile?.slug ? <Link href={`/v/${profile.slug}`} className={buttonStyles("secondary")}>View page</Link> : null}
      >
        <ActionMessage message={message} error={error} />
        {isLoading ? (
          <AppLoadingState rows={3} />
        ) : (
          <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_420px]">
            <form onSubmit={(event) => { event.preventDefault(); void saveProfile(); }} className="app-card grid gap-5 p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Shop name"><input value={form.displayName} onChange={(event) => updateField("displayName", event.target.value)} className={fieldClass} /></Field>
                <Field label="Category"><input value={form.category} onChange={(event) => updateField("category", event.target.value)} className={fieldClass} /></Field>
                <Field label="About your shop" className="sm:col-span-2"><textarea value={form.bio} onChange={(event) => updateField("bio", event.target.value)} className={`${fieldClass} min-h-28`} placeholder="What you make or sell, and what makes it special" /></Field>
                <Field label="Page address" hint={`Your page: /v/${form.slug || "your-shop"}`}><input value={form.slug} onChange={(event) => updateField("slug", event.target.value)} className={fieldClass} /></Field>
                <Field label="WhatsApp"><input value={form.whatsapp} onChange={(event) => updateField("whatsapp", event.target.value)} inputMode="tel" className={fieldClass} /></Field>
                <Field label="Instagram link"><input value={form.instagramUrl} onChange={(event) => updateField("instagramUrl", event.target.value)} inputMode="url" className={fieldClass} /></Field>
                <Field label="Website"><input value={form.websiteUrl} onChange={(event) => updateField("websiteUrl", event.target.value)} inputMode="url" className={fieldClass} /></Field>
              </div>
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <ImageCropUpload uploadType="profile_picture" preset="profile" label="Logo or photo" value={form.profileImageUrl} onUploaded={(url) => updateField("profileImageUrl", url)} />
                <ImageCropUpload uploadType="stall_banner" preset="banner" label="Banner" value={form.bannerImageUrl} onUploaded={(url) => updateField("bannerImageUrl", url)} />
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
                <input type="checkbox" checked={form.isPublic} onChange={(event) => updateField("isPublic", event.target.checked)} className="h-5 w-5" />
                Show my profile to shoppers
              </label>
              <button type="submit" disabled={isSaving} className={buttonStyles("primary", "sm:justify-self-start")}>{isSaving ? "Saving…" : "Save profile"}</button>
            </form>
            <section aria-label="Preview">
              <h2 className="mb-3 text-lg font-bold">Preview</h2>
              <VendorBoutiqueHeader preview banner={form.bannerImageUrl} logo={form.profileImageUrl} title={form.displayName || "Your shop"} category={form.category} description={form.bio} stats={[]} />
            </section>
          </div>
        )}
      </WorkspacePage>
    </RoleShell>
  );
}
