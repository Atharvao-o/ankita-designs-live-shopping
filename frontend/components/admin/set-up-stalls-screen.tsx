"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, RefreshCw, Send, UserPlus } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppCard, AppEmptyState, AppLoadingState } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, fieldClass } from "@/components/ui/workspace";
import { getAdminExhibitions, getAdminVendors, getExhibitionInvites, markInviteSent, renewInvite, setUpExhibitionStalls, type VendorInvite } from "@/lib/api";
import type { Exhibition, Vendor } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_AT_ONCE = 300;
const stages: Array<{ key: VendorInvite["stage"]; label: string; bar: string }> = [
  { key: "ready", label: "Ready", bar: "bg-success" },
  { key: "started", label: "Setting up", bar: "bg-warning" },
  { key: "sent", label: "Link sent", bar: "bg-primary" },
  { key: "new", label: "Not sent", bar: "bg-muted-foreground/40" }
];

const inviteLink = (invite: VendorInvite) => `${window.location.origin}/join/${invite.token}`;

export function SetUpStallsScreen() {
  const [exhibitions, setExhibitions] = useState<Exhibition[] | null>(null);
  const [exhibitionId, setExhibitionId] = useState("");
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [invites, setInvites] = useState<VendorInvite[] | null>(null);
  const [stage, setStage] = useState<VendorInvite["stage"] | "all">("all");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    Promise.all([getAdminExhibitions(), getAdminVendors()])
      .then(([all, allVendors]) => {
        const open = all.filter((item) => !["ended", "cancelled"].includes(item.status));
        const query = new URLSearchParams(window.location.search);
        const wanted = query.get("exhibition");
        const vendorId = query.get("vendor");
        setVendors(allVendors);
        if (vendorId) setChosen([vendorId]);
        setExhibitions(open);
        setExhibitionId(open.find((item) => item.id === wanted)?.id ?? open[0]?.id ?? "");
      })
      .catch((reason: Error) => setError(reason.message));
  }, []);

  const loadInvites = useCallback(async () => {
    if (!exhibitionId) return;
    try {
      setInvites(await getExhibitionInvites(exhibitionId));
    } catch (reason) {
      setError((reason as Error).message);
    }
  }, [exhibitionId]);

  useEffect(() => {
    setInvites(null);
    void loadInvites();
    // Coming back from WhatsApp shows who has started since.
    window.addEventListener("focus", loadInvites);
    return () => window.removeEventListener("focus", loadInvites);
  }, [loadInvites]);

  const waiting = vendors.filter((vendor) => vendor.status === "pending").length;
  const approved = vendors.filter((vendor) => vendor.status === "approved");
  const withoutLink = invites ? approved.filter((vendor) => !invites.some((invite) => invite.vendorId === vendor.id)) : [];
  const picked = withoutLink.filter((vendor) => chosen.includes(vendor.id));
  const matches = withoutLink.filter((vendor) => `${vendor.displayName} ${vendor.businessCategory ?? ""} ${vendor.phone ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));
  const allMatchesPicked = matches.length > 0 && matches.every((vendor) => chosen.includes(vendor.id));
  const exhibition = exhibitions?.find((item) => item.id === exhibitionId);
  const visible = (invites ?? []).filter((invite) => stage === "all" || invite.stage === stage);
  const nextToSend = invites?.find((invite) => invite.stage === "new");

  const toggle = (ids: string[], on: boolean) => setChosen((current) => [...current.filter((id) => !ids.includes(id)), ...(on ? ids : [])]);

  const createStalls = async () => {
    setIsSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await setUpExhibitionStalls(exhibitionId, picked.slice(0, MAX_AT_ONCE).map((vendor) => vendor.id));
      setInvites(result.invites);
      if (result.skipped.length) setError(`${result.skipped.map((item) => item.reason).join(". ")}.`);
      if (result.added) {
        setSearch("");
        document.getElementById("links-heading")?.scrollIntoView({ behavior: "smooth" });
        setMessage(`${result.added} ${result.added === 1 ? "stall is" : "stalls are"} set up. Now send each vendor their link.`);
      }
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setIsSaving(false);
    }
  };

  const inviteText = (invite: VendorInvite) =>
    `Namaste ${invite.shopName}, stall ${invite.stallCode} at ${exhibition?.title} is yours. Log in here, add your products and open it: ${inviteLink(invite)}\n\nThis link is only for you. Please don't share it.`;

  const send = (invite: VendorInvite) => {
    window.open(`https://wa.me/${invite.phone.replace(/\D/g, "")}?text=${encodeURIComponent(inviteText(invite))}`, "_blank", "noopener");
    setInvites((current) => current?.map((item) => (item.id === invite.id && item.stage === "new" ? { ...item, stage: "sent" } : item)) ?? null);
    markInviteSent(invite.id).catch((reason: Error) => setError(reason.message));
  };

  const copy = async (value: string, done: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setError("");
      setMessage(done);
    } catch {
      setError("Your browser blocked copying. Allow clipboard access and try again.");
    }
  };

  const renew = async (invite: VendorInvite) => {
    if (!window.confirm(`Make a new link for ${invite.shopName}? Their old link and password will stop working.`)) return;
    try {
      await renewInvite(invite.id);
      await loadInvites();
      setError("");
      setMessage(`New link ready for ${invite.shopName}. Send it to them.`);
    } catch (reason) {
      setError((reason as Error).message);
    }
  };

  return (
    <RoleShell role="admin">
      <WorkspacePage title="Set up stalls" description="Choose approved vendors. Each one gets a stall and a link to set it up quickly." action={<Link href="/admin/vendors" className={buttonStyles("secondary")}>All vendors</Link>}>
        <ActionMessage message={message} error={error} />

        {exhibitions === null ? (error ? null : <AppLoadingState rows={2} />) : !exhibitions.length ? (
          <AppEmptyState icon={UserPlus} title="Create an exhibition first" description="Vendors get a stall in an exhibition." actionHref="/admin/exhibitions" actionLabel="Go to exhibitions" />
        ) : (
          <div className="grid gap-8">
            <AppCard className="p-5 sm:p-6">
              <label className="grid max-w-md gap-1.5 text-sm font-semibold">
                Exhibition
                <select value={exhibitionId} onChange={(event) => { setExhibitionId(event.target.value); setMessage(""); }} className={fieldClass}>
                  {exhibitions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
              </label>

              <h2 className="mt-6 text-lg font-bold">Approved vendors without a link</h2>
              {waiting ? <p className="mt-1 text-sm text-muted-foreground">{waiting} {waiting === 1 ? "application is" : "applications are"} waiting for you. <Link href="/admin/vendors" className="inline-flex min-h-11 items-center font-semibold text-primary underline">Review {waiting === 1 ? "it" : "them"}</Link></p> : null}

              {invites === null ? (error ? null : <AppLoadingState rows={2} className="mt-3" />) : !withoutLink.length ? (
                <p className="mt-3 text-sm text-muted-foreground">{approved.length ? "Every approved vendor already has a link for this exhibition." : "No vendor is approved yet. Vendors sign up first, then you approve them."}</p>
              ) : (
                <>
                  <input type="search" aria-label="Search vendors" placeholder="Search name, category or phone" value={search} onChange={(event) => setSearch(event.target.value)} className={cn(fieldClass, "mt-3")} />
                  <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3 px-3 text-sm font-semibold">
                    <input type="checkbox" checked={allMatchesPicked} disabled={!matches.length} onChange={(event) => toggle(matches.map((vendor) => vendor.id), event.target.checked)} className="h-5 w-5 shrink-0 accent-primary" />
                    Select all {matches.length}
                  </label>
                  <ul className="mt-1 max-h-[50vh] divide-y divide-border overflow-y-auto rounded-control border border-border" aria-label="Approved vendors">
                    {matches.length ? null : <li className="p-4 text-sm text-muted-foreground">No vendor matches your search.</li>}
                    {matches.map((vendor) => (
                      <li key={vendor.id}>
                        <label className={cn("flex min-h-14 cursor-pointer items-center gap-3 px-3 py-2 transition-colors", chosen.includes(vendor.id) ? "bg-secondary text-secondary-foreground" : "hover:bg-muted")}>
                          <input type="checkbox" checked={chosen.includes(vendor.id)} onChange={(event) => toggle([vendor.id], event.target.checked)} className="h-5 w-5 shrink-0 accent-primary" />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold">{vendor.displayName}</span>
                            <span className="block truncate text-sm opacity-80">{[vendor.businessCategory, vendor.phone].filter(Boolean).join(", ")}</span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  {picked.length > MAX_AT_ONCE ? <p className="mt-3 text-sm text-muted-foreground">Up to {MAX_AT_ONCE} are set up at a time. Press the button again for the rest.</p> : null}
                  <button type="button" onClick={() => void createStalls()} disabled={isSaving || !picked.length} className={buttonStyles("primary", "mt-4 max-sm:w-full")}>
                    {isSaving ? "Setting up…" : picked.length ? `Set up ${Math.min(picked.length, MAX_AT_ONCE)} ${picked.length === 1 ? "stall" : "stalls"}` : "Choose vendors first"}
                  </button>
                </>
              )}
            </AppCard>

            <section aria-labelledby="links-heading">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="links-heading" className="scroll-mt-24 text-xl font-bold">Stall links</h2>
                {invites?.length ? (
                  <div className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
                    {nextToSend ? <button type="button" onClick={() => send(nextToSend)} className={buttonStyles("primary", "gap-2")}><Send className="h-4 w-4" aria-hidden />Send next</button> : null}
                    <button type="button" onClick={() => void copy(visible.map((invite) => [invite.shopName, invite.phone, invite.stallCode, inviteLink(invite)].join("\t")).join("\n"), `Copied ${visible.length} links. Paste them into a sheet.`)} disabled={!visible.length} className={buttonStyles("secondary", "gap-2")}><Copy className="h-4 w-4" aria-hidden />Copy {visible.length} links</button>
                  </div>
                ) : null}
              </div>

              {invites === null ? (error ? null : <AppLoadingState rows={2} className="mt-4" />) : !invites.length ? (
                <AppEmptyState compact icon={Send} title="No links yet" description="Choose vendors above and their links show up here." className="mt-4" />
              ) : (
                <>
                  <div className="mt-4 flex h-3 overflow-hidden rounded-full" aria-hidden>
                    {stages.map(({ key, bar }) => <span key={key} style={{ flexGrow: invites.filter((invite) => invite.stage === key).length }} className={cn("basis-0 transition-[flex-grow] duration-500", bar)} />)}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Show">
                    {[{ key: "all" as const, label: "All" }, ...stages].map(({ key, label }) => (
                      <button key={key} type="button" aria-pressed={stage === key} onClick={() => setStage(key)} className={cn("min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors", stage === key ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-primary")}>
                        {label} <span className="tabular-nums">{key === "all" ? invites.length : invites.filter((invite) => invite.stage === key).length}</span>
                      </button>
                    ))}
                  </div>
                  <ul className="mt-4 divide-y divide-border rounded-card border border-border bg-card" aria-label="Stall links">
                    {visible.length ? null : <li className="p-5 text-sm text-muted-foreground">None here.</li>}
                    {visible.map((invite) => (
                      <li key={invite.vendorId} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
                        <span className="grid h-11 w-14 shrink-0 place-items-center rounded-control bg-secondary text-sm font-bold text-secondary-foreground">{invite.stallCode}</span>
                        <div className="min-w-0 flex-1 basis-40">
                          <p className="truncate font-semibold">{invite.shopName}</p>
                          <p className="text-sm text-muted-foreground">
                            {invite.stage === "ready" ? <Check className="mr-1 inline h-4 w-4 text-success" aria-hidden /> : null}
                            {stages.find((item) => item.key === invite.stage)?.label}{invite.products ? `, ${invite.products} ${invite.products === 1 ? "product" : "products"}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 max-sm:w-full">
                          {invite.stage === "ready" ? null : <button type="button" onClick={() => send(invite)} aria-label={`Send ${invite.shopName} their link on WhatsApp`} className={buttonStyles("secondary", "max-sm:flex-1")}>{invite.stage === "new" ? "Send on WhatsApp" : "Remind"}</button>}
                          <button type="button" onClick={() => void copy(inviteLink(invite), `Copied the link for ${invite.shopName}.`)} aria-label={`Copy the link for ${invite.shopName}`} title="Copy link" className="app-icon-button"><Copy className="h-4 w-4" aria-hidden /></button>
                          <button type="button" onClick={() => void renew(invite)} aria-label={`Make a new link for ${invite.shopName}`} title="New link" className="app-icon-button"><RefreshCw className="h-4 w-4" aria-hidden /></button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>
        )}
      </WorkspacePage>
    </RoleShell>
  );
}
