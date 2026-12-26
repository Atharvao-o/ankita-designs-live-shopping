"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Trash2 } from "lucide-react";
import { AuthField } from "@/components/auth/auth-shell";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AppBrand, AppLoadingState, Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/workspace";
import { Petals, StallFront } from "@/components/vendor/stall-front";
import { acceptInvite, createVendorProduct, getInvite, getVendorProducts, openInvitedStall, uploadImage, type InviteDetails } from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";
import { STALL_COLOURS, makeStallArt, shrinkPhoto } from "@/lib/stall-art";
import type { Product } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";

type Step = "welcome" | "stall" | "products" | "open" | "done";
type Draft = { id: number; preview: string; file: File; url?: string; error?: string; title: string; price: string; stock: string };

const steps: Array<{ key: Step; label: string }> = [
  { key: "stall", label: "Stall" },
  { key: "products", label: "Products" },
  { key: "open", label: "Open" }
];
const digitsOnly = (value: string) => value.replace(/\D/g, "").slice(0, 7);
const isComplete = (draft: Draft) => Boolean(draft.url && draft.title.trim() && Number(draft.price) > 0 && Number(draft.stock) > 0);

export function VendorQuickSetup({ token }: { token: string }) {
  const setCurrentUser = useExpoStore((state) => state.setCurrentUser);
  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [step, setStep] = useState<Step>("welcome");
  const [shopName, setShopName] = useState("");
  const [colour, setColour] = useState(STALL_COLOURS[0].value);
  const [saved, setSaved] = useState<Product[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [signedInAsOther, setSignedInAsOther] = useState(false);
  const nextId = useRef(0);
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  const loadProducts = async (stallId: string) => {
    setSaved((await getVendorProducts()).filter((product) => product.stallId === stallId));
  };

  useEffect(() => {
    getInvite(token)
      .then(async (details) => {
        setInvite(details);
        setShopName(details.shopName);
        const { currentUser, currentVendor } = useExpoStore.getState();
        const isThisVendor = currentVendor?.id === details.vendorId;
        setSignedInAsOther(Boolean(currentUser && !isThisVendor));
        if (isThisVendor) {
          // Shows the organiser that this vendor has started.
          if (!details.ready) await acceptInvite(token);
          await loadProducts(details.stallId);
          setStep(details.ready ? "done" : "stall");
        }
      })
      .catch((reason: Error) => setError(reason.message));
  }, [token]);

  useEffect(() => {
    if (step === "welcome") return;
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    run(async () => {
      const result = await acceptInvite(token);
      setCurrentUser(result.user, result.token, result.vendor ?? null);
      if (invite) await loadProducts(invite.stallId);
      setStep("stall");
    });

  const change = (id: number, update: Partial<Draft>) => setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, ...update } : draft)));

  const uploadDraft = async (draft: Draft) => {
    change(draft.id, { error: undefined });
    try {
      change(draft.id, { url: (await uploadImage("product_image", await shrinkPhoto(draft.file))).url });
    } catch (reason) {
      change(draft.id, { error: (reason as Error).message });
    }
  };

  const addPhotos = async (files: FileList | null) => {
    const added = Array.from(files ?? []).slice(0, 20).map((file) => ({ id: nextId.current++, file, preview: URL.createObjectURL(file), title: "", price: "", stock: "1" }));
    setDrafts((current) => [...current, ...added]);
    // Three at a time keeps a slow phone connection usable.
    const queue = [...added];
    await Promise.all([0, 1, 2].map(async () => {
      for (let draft = queue.shift(); draft; draft = queue.shift()) await uploadDraft(draft);
    }));
  };

  const removeDraft = (draft: Draft) => {
    URL.revokeObjectURL(draft.preview);
    setDrafts((current) => current.filter((item) => item.id !== draft.id));
  };

  const saveProducts = () =>
    run(async () => {
      if (!invite) return;
      for (const draft of drafts) {
        const product = await createVendorProduct({ title: draft.title.trim(), description: "", price: Number(draft.price), images: [draft.url as string], stock: Number(draft.stock), status: "active", stallId: invite.stallId });
        // Moved over one by one, so trying again after a lost connection never adds a product twice.
        setSaved((current) => [...current, product]);
        removeDraft(draft);
      }
      setStep("open");
    });

  const openStall = () =>
    run(async () => {
      if (!invite) return;
      const art = await makeStallArt(shopName.trim(), colour);
      const [banner, logo] = await Promise.all([uploadImage("stall_banner", art.banner), uploadImage("vendor_logo", art.logo)]);
      await openInvitedStall(token, { shopName: shopName.trim(), bannerImage: banner.url, vendorLogo: logo.url, password: invite.needsLogin ? undefined : password });
      const { currentUser, authToken, currentVendor } = useExpoStore.getState();
      if (currentVendor) setCurrentUser(currentUser, authToken, { ...currentVendor, displayName: shopName.trim() });
      setStep("done");
    });

  const phone = useExpoStore((state) => state.currentUser?.phone);
  const photos = [...saved.map((product) => product.images[0]), ...drafts.map((draft) => draft.preview)];
  const unfinished = drafts.filter((draft) => !isComplete(draft)).length;
  const uploading = drafts.some((draft) => !draft.url && !draft.error);
  const stepIndex = steps.findIndex((item) => item.key === step);
  const headingClass = "text-2xl font-bold tracking-tight outline-none sm:text-3xl";

  return (
    <div className="app-page">
      <header className="app-container flex h-16 items-center justify-between">
        <AppBrand compact context={invite?.exhibitionTitle ?? "Live shopping"} />
        <ThemeToggle />
      </header>

      <main className="mx-auto w-full max-w-lg px-4 pb-32">
        {!invite ? (
          error ? (
            <>
              <h1 className={headingClass}>We couldn&apos;t open this link</h1>
              <Notice tone="error" className="mt-4">{error}</Notice>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" onClick={() => window.location.reload()} className={buttonStyles("primary")}>Try again</button>
                <Link href="/login" className={buttonStyles("secondary")}>Log in</Link>
              </div>
            </>
          ) : <AppLoadingState rows={2} />
        ) : (
          <>
            {stepIndex >= 0 ? (
              <ol className="mb-5 flex gap-2" aria-label="Steps">
                {steps.map((item, index) => (
                  <li key={item.key} aria-current={index === stepIndex ? "step" : undefined} className={cn("flex-1 border-t-4 pt-2 text-sm font-semibold transition-colors", index <= stepIndex ? "border-primary text-foreground" : "border-border text-muted-foreground")}>
                    {index < stepIndex ? <Check className="mr-1 inline h-4 w-4 text-success" aria-label="Done:" /> : null}{item.label}
                  </li>
                ))}
              </ol>
            ) : null}

            <StallFront name={shopName} colour={colour} photos={photos} open={step === "done"} />
            {step === "done" ? <Petals /> : null}
            {error ? <Notice tone="error" className="mt-5">{error}</Notice> : null}

            {step === "welcome" ? (
              <section className="mt-6 text-center">
                <h1 className={headingClass}>Stall {invite.stallCode} is yours</h1>
                <p className="mt-2 text-muted-foreground">{invite.needsLogin ? invite.ready ? "Log in to see your stall." : "Log in with the email or phone number you signed up with. Then add your photos and prices, and open." : "Pick a colour, add your photos and prices, then open. Keep a few product photos ready."}</p>
                {signedInAsOther ? <Notice tone="warning" className="mt-4 text-left">You are logged in to another account on this phone. Carrying on will switch to this stall.</Notice> : null}
                {invite.needsLogin
                  ? <Link href={`/login?next=${encodeURIComponent(`/join/${token}`)}`} className={buttonStyles("primary", "mt-6 min-h-12 w-full")}>Log in</Link>
                  : <button type="button" onClick={() => void start()} disabled={busy} className={buttonStyles("primary", "mt-6 min-h-12 w-full")}>{busy ? "Opening…" : "Set up my stall"}</button>}
              </section>
            ) : null}

            {step === "stall" ? (
              <form className="mt-6" onSubmit={(event) => { event.preventDefault(); setStep("products"); }}>
                <h1 ref={headingRef} tabIndex={-1} className={headingClass}>Make it look like yours</h1>
                <AuthField label="Shop name" className="mt-5">
                  <input required pattern=".*\S.*" title="Add your shop name" maxLength={120} value={shopName} onChange={(event) => setShopName(event.target.value)} className={cn(fieldClass, "min-h-12")} />
                </AuthField>
                <fieldset className="mt-5">
                  <legend className="text-sm font-semibold">Stall colour</legend>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {STALL_COLOURS.map((item) => (
                      <label key={item.value} className={cn("flex min-h-14 cursor-pointer items-center justify-between gap-1 rounded-control px-3 text-sm font-semibold text-white ring-offset-2 ring-offset-background focus-within:ring-4 focus-within:ring-ring", colour === item.value && "ring-2 ring-foreground")} style={{ background: item.value }}>
                        <input type="radio" name="colour" value={item.value} checked={colour === item.value} onChange={() => setColour(item.value)} className="sr-only" />
                        {item.name}
                        {colour === item.value ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <button type="submit" className={buttonStyles("primary", "mt-7 min-h-12 w-full")}>Next: add products</button>
              </form>
            ) : null}

            {step === "products" ? (
              <section className="mt-6">
                <h1 ref={headingRef} tabIndex={-1} className={headingClass}>Add your products</h1>
                <p className="mt-2 text-muted-foreground">Choose all your photos together, then type a name and price for each. You need at least 2 products to go live.</p>
                <label className="mt-5 flex min-h-20 cursor-pointer items-center justify-center gap-3 rounded-card border-2 border-dashed border-primary bg-secondary px-4 text-base font-semibold text-secondary-foreground focus-within:ring-4 focus-within:ring-ring">
                  <ImagePlus className="h-6 w-6" aria-hidden />
                  {photos.length ? "Add more photos" : "Choose photos"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} className="sr-only" onChange={(event) => { void addPhotos(event.target.files); event.target.value = ""; }} />
                </label>

                {drafts.length ? (
                  <ul className="mt-4 grid gap-3" aria-label="New products">
                    {drafts.map((draft, index) => (
                      <li key={draft.id} className="app-card p-3">
                        <div className="flex gap-3">
                          <div className="relative h-[104px] w-20 shrink-0 overflow-hidden rounded-control bg-muted">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={draft.preview} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />
                            {!draft.url && !draft.error ? <span className="absolute inset-x-0 bottom-0 bg-black/75 py-1 text-center text-xs font-semibold text-white">Sending…</span> : null}
                          </div>
                          <div className="grid min-w-0 flex-1 gap-2">
                            <div className="flex gap-1">
                              <input aria-label={`Name of product ${index + 1}`} placeholder="Product name" maxLength={255} value={draft.title} onChange={(event) => change(draft.id, { title: event.target.value })} className={fieldClass} />
                              <button type="button" disabled={busy} onClick={() => removeDraft(draft)} aria-label={`Remove product ${index + 1}`} className="app-icon-button shrink-0"><Trash2 className="h-4 w-4" aria-hidden /></button>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <label className="flex items-center gap-1.5 text-sm font-semibold">₹<input aria-label={`Price of product ${index + 1}`} inputMode="numeric" placeholder="Price" value={draft.price} onChange={(event) => change(draft.id, { price: digitsOnly(event.target.value) })} className={fieldClass} /></label>
                              <label className="flex items-center gap-1.5 text-sm font-semibold">Qty<input aria-label={`How many of product ${index + 1}`} inputMode="numeric" value={draft.stock} onChange={(event) => change(draft.id, { stock: digitsOnly(event.target.value) })} className={fieldClass} /></label>
                            </div>
                          </div>
                        </div>
                        {draft.error ? <div className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-destructive">{draft.error}<button type="button" onClick={() => void uploadDraft(draft)} className="min-h-11 px-2 underline">Try again</button></div> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {saved.length ? (
                  <>
                    <h2 className="mt-6 text-base font-bold">In your stall</h2>
                    <ul className="mt-2 grid gap-2">
                      {saved.map((product) => (
                        <li key={product.id} className="flex items-center gap-3 text-sm">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={product.images[0]} alt="" className="h-12 w-12 rounded-control bg-muted object-cover" />
                          <span className="min-w-0 flex-1 truncate font-semibold">{product.title}</span>
                          <span className="tabular-nums">{formatPrice(product.price)}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}

                <div className="mt-7 grid gap-2">
                  {unfinished && !uploading ? <p role="status" className="text-center text-sm text-muted-foreground">{unfinished} {unfinished === 1 ? "product needs" : "products need"} a photo, name, price or quantity.</p> : null}
                  <button type="button" onClick={() => void saveProducts()} disabled={busy || unfinished > 0 || !photos.length} className={buttonStyles("primary", "min-h-12 w-full")}>{busy ? "Saving…" : uploading ? "Sending photos…" : "Next: open your stall"}</button>
                  <button type="button" onClick={() => setStep("stall")} disabled={busy} className={buttonStyles("ghost", "w-full")}>Back</button>
                </div>
              </section>
            ) : null}

            {step === "open" ? (
              <form className="mt-6" onSubmit={(event) => { event.preventDefault(); void openStall(); }}>
                <h1 ref={headingRef} tabIndex={-1} className={headingClass}>{invite.needsLogin ? "Ready to open" : "Choose a password"}</h1>
                <p className="mt-2 text-muted-foreground">{invite.needsLogin ? `${saved.length} ${saved.length === 1 ? "product is" : "products are"} on the counter.` : `Next time, log in with your phone number${phone ? ` ${phone}` : ""} and this password.`}</p>
                {invite.needsLogin ? null : (
                  <>
                    <input type="text" name="username" autoComplete="username" value={phone ?? ""} readOnly hidden />
                    <AuthField label="Password" hint="at least 8 characters" className="mt-5">
                      <input type="password" required minLength={8} maxLength={128} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} className={cn(fieldClass, "min-h-12")} />
                    </AuthField>
                  </>
                )}
                <button type="submit" disabled={busy} className={buttonStyles("primary", "mt-7 min-h-12 w-full")}>{busy ? "Opening…" : "Open my stall"}</button>
                <button type="button" onClick={() => setStep("products")} disabled={busy} className={buttonStyles("ghost", "mt-2 w-full")}>Back</button>
              </form>
            ) : null}

            {step === "done" ? (
              <section className="mt-6 text-center">
                <h1 ref={headingRef} tabIndex={-1} className={headingClass}>Your stall is open</h1>
                <p className="mt-2 text-muted-foreground">Stall {invite.stallCode} at {invite.exhibitionTitle}, with {saved.length} {saved.length === 1 ? "product" : "products"}.</p>
                <div className="mt-6 grid gap-2">
                  <Link href={`/stalls/${invite.stallId}/store`} className={buttonStyles("primary", "min-h-12")}>See your stall</Link>
                  <Link href="/vendor" className={buttonStyles("secondary", "min-h-12")}>Go to my dashboard</Link>
                </div>
              </section>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
