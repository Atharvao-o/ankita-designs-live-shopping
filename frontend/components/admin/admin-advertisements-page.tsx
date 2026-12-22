"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { GalleryHorizontal } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { ImageCropUpload } from "@/components/uploads/image-crop-upload";
import { AppImage } from "@/components/ui/app-image";
import { AppEmptyState, AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, Field, fieldClass } from "@/components/ui/workspace";
import {
  createAdminAdvertisement,
  deleteAdminAdvertisement,
  getAdminAdvertisements,
  getAdminExhibitions,
  getAdminStalls,
  patchAdminAdvertisement
} from "@/lib/api";
import { formatDate } from "@/lib/format";
import { AdvertisementBanner, Exhibition, Stall } from "@/lib/types";

function bannerStatus(banner: AdvertisementBanner) {
  if (!banner.isActive) return "off";
  const now = Date.now();
  if (banner.startsAt && new Date(banner.startsAt).getTime() > now) return "scheduled";
  if (banner.endsAt && new Date(banner.endsAt).getTime() <= now) return "expired";
  return "active";
}

export function AdminAdvertisementsPageContent() {
  const [banners, setBanners] = useState<AdvertisementBanner[]>([]);
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [title, setTitle] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [altText, setAltText] = useState("");
  const [destinationType, setDestinationType] = useState<AdvertisementBanner["destinationType"]>("exhibition");
  const [destinationId, setDestinationId] = useState("");
  const [displayOrder, setDisplayOrder] = useState("0");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [bannerResponse, exhibitionResponse, stallResponse] = await Promise.all([
        getAdminAdvertisements(),
        getAdminExhibitions(),
        getAdminStalls()
      ]);
      setBanners(bannerResponse);
      setExhibitions(exhibitionResponse);
      setStalls(stallResponse);
      setError("");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load the banners.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const destinationOptions = useMemo(() => {
    if (destinationType === "exhibition") {
      return exhibitions.map((exhibition) => ({ id: exhibition.id, label: exhibition.title }));
    }
    return stalls.map((stall) => ({
      id: stall.id,
      label: `${stall.name || stall.stallCode || "Stall"}${stall.exhibitionTitle ? ` - ${stall.exhibitionTitle}` : ""}`
    }));
  }, [destinationType, exhibitions, stalls]);

  useEffect(() => {
    if (!destinationOptions.some((option) => option.id === destinationId)) {
      setDestinationId(destinationOptions[0]?.id ?? "");
    }
  }, [destinationId, destinationOptions]);

  const resetForm = () => {
    setTitle("");
    setImageUrl("");
    setAltText("");
    setDisplayOrder("0");
    setStartsAt("");
    setEndsAt("");
    setIsActive(true);
  };

  const submitBanner = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!imageUrl) {
      setError("Add an image first.");
      return;
    }
    if (!destinationId) {
      setError(`Create or select a ${destinationType} before saving this banner.`);
      return;
    }
    if (startsAt && endsAt && new Date(startsAt) >= new Date(endsAt)) {
      setError("Banner start time must be before its end time.");
      return;
    }

    setIsSaving(true);
    try {
      await createAdminAdvertisement({
        title: title.trim(),
        imageUrl,
        altText: altText.trim() || title.trim(),
        destinationType,
        destinationId,
        displayOrder: Number(displayOrder || 0),
        isActive,
        startsAt: startsAt || null,
        endsAt: endsAt || null
      });
      resetForm();
      setSuccess("Banner added.");
      await loadData();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not save the banner.");
    } finally {
      setIsSaving(false);
    }
  };

  const toggleBanner = async (banner: AdvertisementBanner) => {
    setBusyId(banner.id);
    setError("");
    setSuccess("");
    try {
      await patchAdminAdvertisement(banner.id, { isActive: !banner.isActive });
      setSuccess(`${banner.title} is ${banner.isActive ? "off" : "on"}.`);
      await loadData();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not update banner status.");
    } finally {
      setBusyId("");
    }
  };

  const removeBanner = async (banner: AdvertisementBanner) => {
    if (!window.confirm(`Delete "${banner.title}"?`)) return;
    setBusyId(banner.id);
    setError("");
    setSuccess("");
    try {
      await deleteAdminAdvertisement(banner.id);
      setSuccess(`${banner.title} deleted.`);
      await loadData();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not delete banner.");
    } finally {
      setBusyId("");
    }
  };

  return (
    <RoleShell role="admin">
      <WorkspacePage title="Banners" description="These rotate at the top of the home page.">
        <ActionMessage message={success} error={error} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          <section aria-label="Banners" className="min-w-0">
            {isLoading && !banners.length ? (
              <AppLoadingState rows={3} />
            ) : banners.length ? (
              <ul className="grid gap-4">
                {banners.map((banner) => (
                  <li key={banner.id} className="app-card overflow-hidden">
                    <AppImage src={banner.imageUrl} alt={banner.altText || banner.title} className="aspect-[16/5] w-full !rounded-none bg-muted" fallbackSrc="/stalls/stall-placeholder.png" />
                    <div className="flex flex-wrap items-center gap-3 p-4">
                      <div className="min-w-0 flex-1 basis-48">
                        <h2 className="font-semibold">{banner.title}</h2>
                        <p className="text-sm text-muted-foreground">Opens {banner.destinationType === "stall" ? "a stall" : "an exhibition"} · position {banner.displayOrder}</p>
                        {banner.startsAt || banner.endsAt ? <p className="text-sm text-muted-foreground">{[banner.startsAt ? `From ${formatDate(banner.startsAt, true)}` : "", banner.endsAt ? `until ${formatDate(banner.endsAt, true)}` : ""].filter(Boolean).join(" ")}</p> : null}
                      </div>
                      <AppStatusPill status={bannerStatus(banner)} />
                      <div className="flex flex-wrap gap-1 max-sm:-ml-3 max-sm:w-full">
                        <Link href={banner.destinationUrl} target="_blank" className={buttonStyles("ghost", "!px-3")} aria-label={`Open the page for ${banner.title} in a new tab`}>Open page</Link>
                        <button type="button" disabled={busyId === banner.id} onClick={() => void toggleBanner(banner)} className={buttonStyles("ghost", "!px-3")} aria-label={`${banner.isActive ? "Turn off" : "Turn on"} ${banner.title}`}>{banner.isActive ? "Turn off" : "Turn on"}</button>
                        <button type="button" disabled={busyId === banner.id} onClick={() => void removeBanner(banner)} className={buttonStyles("ghost", "!px-3 !text-destructive")} aria-label={`Delete ${banner.title}`}>Delete</button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : error ? null : (
              <AppEmptyState icon={GalleryHorizontal} title="No banners yet" description="The home page simply starts with the feed until you add one." />
            )}
          </section>

          <form onSubmit={submitBanner} className="app-card grid gap-4 p-5">
            <h2 className="text-lg font-bold">Add a banner</h2>
            <Field label="Title"><input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={255} className={fieldClass} /></Field>
            <ImageCropUpload uploadType="advertisement_banner" preset="advertisement" value={imageUrl} onUploaded={setImageUrl} label="Image" />
            <Field label="Describe the image" hint="Read aloud to people who can't see it."><input value={altText} onChange={(event) => setAltText(event.target.value)} maxLength={255} className={fieldClass} /></Field>
            <Field label="When tapped, open">
              <select value={destinationType} onChange={(event) => setDestinationType(event.target.value as AdvertisementBanner["destinationType"])} className={fieldClass}>
                <option value="exhibition">An exhibition</option>
                <option value="stall">A stall</option>
              </select>
            </Field>
            <Field label={destinationType === "stall" ? "Which stall" : "Which exhibition"}>
              <select value={destinationId} onChange={(event) => setDestinationId(event.target.value)} required className={fieldClass}>
                {destinationOptions.length ? destinationOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>) : <option value="">None yet</option>}
              </select>
            </Field>
            <Field label="Starts" hint="Leave empty to start now."><input value={startsAt} onChange={(event) => setStartsAt(event.target.value)} type="datetime-local" className={fieldClass} /></Field>
            <Field label="Ends" hint="Leave empty to keep it running."><input value={endsAt} onChange={(event) => setEndsAt(event.target.value)} type="datetime-local" className={fieldClass} /></Field>
            <Field label="Position" hint="Lower numbers show first."><input value={displayOrder} onChange={(event) => setDisplayOrder(event.target.value.replace(/[^0-9-]/g, ""))} inputMode="numeric" className={fieldClass} /></Field>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
              <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="h-5 w-5" />
              Turn it on straight away
            </label>
            <button type="submit" disabled={isSaving || !destinationOptions.length} className={buttonStyles("primary")}>{isSaving ? "Saving…" : "Add banner"}</button>
          </form>
        </div>
      </WorkspacePage>
    </RoleShell>
  );
}
