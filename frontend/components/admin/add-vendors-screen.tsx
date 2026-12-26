"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, RefreshCw, Send, Trash2, UserPlus } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppCard, AppEmptyState, AppLoadingState } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, fieldClass } from "@/components/ui/workspace";
import { addExhibitionVendors, getAdminExhibitions, getExhibitionInvites, markInviteSent, renewInvite, type VendorInvite } from "@/lib/api";
import type { Exhibition } from "@/lib/types";
import { cn } from "@/lib/utils";
import { isVendorPhone, parseVendorList, type VendorRow } from "@/lib/vendor-list";

const MAX_ROWS = 300;
const stages: Array<{ key: VendorInvite["stage"]; label: string; bar: string }> = [
  { key: "ready", label: "Ready", bar: "bg-success" },
  { key: "started", label: "Setting up", bar: "bg-warning" },
  { key: "sent", label: "Link sent", bar: "bg-primary" },
  { key: "new", label: "Not sent", bar: "bg-muted-foreground/40" }
];

type DraftRow = VendorRow & { key: number; problem?: string };

function rowProblem(row: DraftRow, rows: DraftRow[]): string {
  if (!row.name.trim()) return "Add a shop name";
  if (!isVendorPhone(row.phone)) return "Check the phone number";
  const last10 = (value: string) => value.replace(/\D/g, "").slice(-10);
  if (rows.some((other) => other.key < row.key && last10(other.phone) === last10(row.phone))) return "Same phone number as another row";
  return row.problem ?? "";
}

const inviteLink = (invite: VendorInvite) => `${window.location.origin}/join/${invite.token}`;

export function AddVendorsScreen() {
  const [exhibitions, setExhibitions] = useState<Exhibition[] | null>(null);
  const [exhibitionId, setExhibitionId] = useState("");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [invites, setInvites] = useState<VendorInvite[] | null>(null);
  const [stage, setStage] = useState<VendorInvite["stage"] | "all">("all");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    getAdminExhibitions()
      .then((all) => {
        const open = all.filter((item) => !["ended", "cancelled"].includes(item.status));
        const wanted = new URLSearchParams(window.location.search).get("exhibition");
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

  const problems = useMemo(() => rows.map((row) => rowProblem(row, rows)), [rows]);
  const goodRows = rows.filter((_, index) => !problems[index]);
  const exhibition = exhibitions?.find((item) => item.id === exhibitionId);
  const visible = (invites ?? []).filter((invite) => stage === "all" || invite.stage === stage);
  const nextToSend = invites?.find((invite) => invite.stage === "new");

  const checkList = () => {
    const parsed = parseVendorList(text);
    setMessage("");
    setError(parsed.length > MAX_ROWS ? `Add up to ${MAX_ROWS} vendors at a time. This list has ${parsed.length}.` : parsed.length ? "" : "Paste at least one vendor.");
    if (parsed.length && parsed.length <= MAX_ROWS) setRows(parsed.map((row, key) => ({ ...row, key })));
  };

  const editRow = (key: number, change: Partial<VendorRow>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change, problem: undefined } : row)));

  const createStalls = async () => {
    setIsSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await addExhibitionVendors(exhibitionId, goodRows.map(({ name, phone, category }) => ({ name, phone, category })));
      const refused = new Map(result.skipped.map((item) => [goodRows[item.index].key, item.reason]));
      const left = rows.filter((row, index) => problems[index] || refused.has(row.key)).map((row) => ({ ...row, problem: refused.get(row.key) }));
      setRows(left);
      if (!left.length) setText("");
      setInvites(result.invites);
      if (!left.length) document.getElementById("links-heading")?.scrollIntoView({ behavior: "smooth" });
      setMessage(`${result.added} ${result.added === 1 ? "stall is" : "stalls are"} set up.${left.length ? ` ${left.length} still need fixing.` : " Now send each vendor their link."}`);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setIsSaving(false);
    }
  };

  const inviteText = (invite: VendorInvite) =>
    `Namaste ${invite.shopName}, stall ${invite.stallCode} at ${exhibition?.title} is yours. Add your products and open it here: ${inviteLink(invite)}\n\nThis link is only for you. Please don't share it.`;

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
      <WorkspacePage title="Add vendors" description="Paste your list once. Everyone gets an approved account, a stall and their own link." action={<Link href="/admin/vendors" className={buttonStyles("secondary")}>All vendors</Link>}>
        <ActionMessage message={message} error={error} />

        {exhibitions === null ? (error ? null : <AppLoadingState rows={2} />) : !exhibitions.length ? (
          <AppEmptyState icon={UserPlus} title="Create an exhibition first" description="Vendors are added to an exhibition, so they can get a stall." actionHref="/admin/exhibitions" actionLabel="Go to exhibitions" />
        ) : (
          <div className="grid gap-8">
            <AppCard className="p-5 sm:p-6">
              <label className="grid max-w-md gap-1.5 text-sm font-semibold">
                Exhibition
                <select value={exhibitionId} onChange={(event) => { setExhibitionId(event.target.value); setMessage(""); }} className={fieldClass}>
                  {exhibitions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select>
              </label>

              {rows.length ? (
                <>
                  <h2 className="mt-6 text-lg font-bold">{goodRows.length === rows.length ? `${rows.length} ready to add` : `${goodRows.length} ready, ${rows.length - goodRows.length} to fix`}</h2>
                  <ul className="mt-3 grid max-h-[60vh] gap-2 overflow-y-auto pr-1" aria-label="Vendors to add">
                    {rows.map((row, index) => (
                      <li key={row.key} className={cn("rounded-control border p-3", problems[index] ? "border-destructive/60 bg-destructive/5" : "border-border")}>
                        <div className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_44px]">
                          <input aria-label={`Shop name, row ${index + 1}`} placeholder="Shop name" maxLength={120} value={row.name} onChange={(event) => editRow(row.key, { name: event.target.value })} className={fieldClass} />
                          <input aria-label={`Phone, row ${index + 1}`} aria-invalid={Boolean(problems[index])} inputMode="tel" placeholder="Phone" maxLength={32} value={row.phone} onChange={(event) => editRow(row.key, { phone: event.target.value })} className={fieldClass} />
                          <div className="flex gap-2 sm:contents">
                            <input aria-label={`Category, row ${index + 1}`} placeholder="Category" maxLength={120} value={row.category} onChange={(event) => editRow(row.key, { category: event.target.value })} className={fieldClass} />
                            <button type="button" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))} aria-label={`Remove row ${index + 1}`} className="app-icon-button shrink-0"><Trash2 className="h-4 w-4" aria-hidden /></button>
                          </div>
                        </div>
                        {problems[index] ? <p className="mt-2 text-sm font-semibold text-destructive">{problems[index]}</p> : null}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 flex flex-wrap gap-2 max-sm:[&>*]:flex-1">
                    <button type="button" onClick={() => void createStalls()} disabled={isSaving || !goodRows.length} className={buttonStyles("primary")}>{isSaving ? "Setting up…" : `Set up ${goodRows.length} ${goodRows.length === 1 ? "stall" : "stalls"}`}</button>
                    <button type="button" onClick={() => setRows([])} disabled={isSaving} className={buttonStyles("secondary")}>Start over</button>
                  </div>
                </>
              ) : (
                <>
                  <label className="mt-5 grid gap-1.5 text-sm font-semibold">
                    <span>Your list <span className="font-normal text-muted-foreground">(one vendor per line: name, phone, category)</span></span>
                    <textarea value={text} onChange={(event) => setText(event.target.value)} placeholder={"Paithani House, 98220 12345, Sarees\nTejas Jewellery, 98900 54321, Jewellery"} className={cn(fieldClass, "min-h-44 py-3 font-normal leading-6")} />
                  </label>
                  <p className="mt-2 text-sm text-muted-foreground">You can copy the columns straight from Excel or Google Sheets.</p>
                  <button type="button" onClick={checkList} disabled={!text.trim()} className={buttonStyles("primary", "mt-4 max-sm:w-full")}>Check list</button>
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
                <AppEmptyState compact icon={Send} title="No links yet" description="Add your list above and each vendor's link shows up here." className="mt-4" />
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
