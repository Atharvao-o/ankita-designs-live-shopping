"use client";

import { FormEvent, ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Boxes, CalendarDays, ReceiptText, Store, UserPlus } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { formatEventDates } from "@/components/marketplace/marketplace-ui";
import { AppCard, AppEmptyState, AppLoadingState, AppStatusPill, Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, Field, SectionTitle, StatRow, fieldClass } from "@/components/ui/workspace";
import { ImageCropUpload } from "@/components/uploads/image-crop-upload";
import {
  acceptVendorRequest,
  approveAdminVendor,
  assignVendorToStall,
  cancelExhibition,
  createAdminExhibition,
  denyVendorRequest,
  endExhibition,
  getAdminAnalytics,
  getAdminDashboard,
  getAdminExhibitionStalls,
  getAdminExhibitions,
  getAdminOrders,
  getAdminStalls,
  getAdminVendors,
  getExhibitionVendorRequests,
  isApiNotFoundError,
  pauseExhibition,
  rejectAdminVendor,
  removeVendorFromStall,
  requestAdminVendorCorrections,
  setOrderPaid,
  resumeExhibition,
  startExhibition
} from "@/lib/api";
import { formatDate, formatDelivery, shortOrderId } from "@/lib/format";
import { MAP_TEMPLATE_OPTIONS, getMapTemplate, getTemplateForStallCount, validateMapTemplateCapacity } from "@/lib/map-templates";
import type { AdminDashboardResponse, Exhibition, Order, Stall, Vendor, VendorExhibitionRequest } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";

const textLink = "inline-flex min-h-8 items-center text-sm font-semibold text-primary hover:underline";
const closedOrderStatuses = ["delivered", "fulfilled", "cancelled"];
const stallLabel = (stall: Stall) => stall.stallCode || stall.number || stall.name || "Stall";
const stallVendor = (stall: Stall) => stall.assignedVendorName || stall.vendorName || "";
const eventStatus = (status: string) => (status === "scheduled" ? "upcoming" : status);

export function AdminDashboardContent() {
  const [dashboard, setDashboard] = useState<AdminDashboardResponse | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboard = async () => {
    setIsLoading(true);
    try {
      const response = await getAdminDashboard();
      setDashboard(response);
      setError("");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load the overview.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const totals = dashboard?.totals;
  const requests = (dashboard?.vendorRequests ?? []).filter((request) => request.status === "pending");
  const todo = [
    { label: "Vendor applications to review", value: totals?.pendingVendors ?? 0, href: "/admin/vendors", action: "Review" },
    { label: "Requests to join an exhibition", value: requests.length, href: "/admin/exhibitions", action: "Answer" },
    { label: "Stalls without a vendor", value: totals?.unassignedStalls ?? 0, href: "/admin/stalls", action: "Assign" }
  ].filter((item) => item.value > 0);
  const activities = (dashboard?.recentActivities ?? []).slice(0, 6);
  const performance = dashboard?.vendorPerformance ?? [];

  return (
    <RoleShell role="admin">
      <WorkspacePage
        title="Overview"
        action={
          <>
            <Link data-tour-id="admin-vendor-requests" href="/admin/vendors" className={buttonStyles("secondary")}>Vendors</Link>
            <Link data-tour-id="admin-create-exhibition" href="/admin/exhibitions" className={buttonStyles("primary")}>Create exhibition</Link>
          </>
        }
      >
        {error ? <Notice tone="error" className="mb-4">{error} <button type="button" onClick={() => void loadDashboard()} className="min-h-8 font-semibold underline">Try again</button></Notice> : null}
        {!dashboard ? (
          isLoading ? <AppLoadingState rows={4} /> : null
        ) : (
          <div className="grid gap-5">
            <StatRow
              items={[
                { label: "Paid sales", value: formatPrice(totals?.revenue ?? 0) },
                { label: "Orders", value: totals?.orders ?? 0 },
                { label: "Live now", value: totals?.liveSessions ?? 0, helper: `${totals?.liveVisitors ?? 0} watching` },
                { label: "Stalls taken", value: `${totals?.assignedStalls ?? 0} of ${totals?.stalls ?? 0}` }
              ]}
            />
            <div className="grid items-start gap-5 xl:grid-cols-2">
              <AppCard data-tour-id="admin-generate-stalls" className="p-5">
                <SectionTitle title="Needs your attention" />
                {todo.length ? (
                  <ul className="divide-y divide-border">
                    {todo.map((item) => (
                      <li key={item.label} className="flex items-center gap-3 py-2.5 text-sm">
                        <span className="min-w-8 text-xl font-bold tabular-nums">{item.value}</span>
                        <span className="min-w-0 flex-1">{item.label}</span>
                        <Link href={item.href} className={buttonStyles("secondary", "!px-4")} aria-label={`${item.action}: ${item.label}`}>{item.action}</Link>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-muted-foreground">You&apos;re all caught up.</p>}
              </AppCard>

              <AppCard className="p-5">
                <SectionTitle title="Current exhibitions" action={<Link href="/admin/exhibitions" className={textLink}>All exhibitions</Link>} />
                {dashboard.activeExhibitions.length ? (
                  <ul className="divide-y divide-border">
                    {dashboard.activeExhibitions.map((exhibition) => (
                      <li key={exhibition.id} className="flex items-center gap-3 py-3">
                        <div className="min-w-0 flex-1">
                          <Link href={`/exhibition/${exhibition.id}`} className="block truncate py-1.5 text-sm font-semibold hover:text-primary">{exhibition.title}</Link>
                          <p className="text-sm text-muted-foreground">{formatEventDates(exhibition.startDate, exhibition.endDate)}</p>
                          <p className="text-sm text-muted-foreground">{exhibition.assignedStallsCount ?? 0} of {exhibition.stallCount ?? exhibition.stall_count ?? 0} stalls taken</p>
                        </div>
                        <AppStatusPill status={eventStatus(exhibition.status)} />
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-muted-foreground">Nothing live or coming up.</p>}
              </AppCard>

              <AppCard className="p-5">
                <SectionTitle title="Recent activity" />
                {activities.length ? (
                  <ul className="divide-y divide-border">
                    {activities.map((activity) => (
                      <li key={activity.id}>
                        <Link href={activity.href ?? "/admin"} className="flex items-center gap-3 py-3 text-sm">
                          <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{activity.title}</span><span className="block truncate text-muted-foreground">{[activity.description, formatDate(activity.createdAt, true)].filter(Boolean).join(" · ")}</span></span>
                          {activity.status ? <AppStatusPill status={activity.status} /> : null}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-muted-foreground">Nothing yet.</p>}
              </AppCard>

              <AppCard className="p-5">
                <SectionTitle title="Top vendors" action={<Link href="/admin/analytics" className={textLink}>Analytics</Link>} />
                {performance.length ? <VendorSales vendors={performance} /> : <p className="text-sm text-muted-foreground">Sales by vendor show up here after the first paid order.</p>}
              </AppCard>
            </div>
          </div>
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

function VendorSales({ vendors }: { vendors: AdminDashboardResponse["vendorPerformance"] }) {
  const highest = Math.max(1, ...vendors.map((vendor) => vendor.revenue));
  return (
    <ul className="grid gap-4">
      {vendors.map((vendor) => (
        <li key={vendor.vendorId ?? vendor.vendor} className="text-sm">
          <div className="flex justify-between gap-3"><span className="min-w-0 truncate font-semibold">{vendor.vendor}</span><span className="shrink-0 tabular-nums">{formatPrice(vendor.revenue)}</span></div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${(vendor.revenue / highest) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function AdminExhibitionsPageContent() {
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [requests, setRequests] = useState<VendorExhibitionRequest[]>([]);
  const [selectedExhibitionId, setSelectedExhibitionId] = useState("");
  const [selectedStallId, setSelectedStallId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [stallCount, setStallCount] = useState("");
  const [mapTemplateId, setMapTemplateId] = useState(() => getTemplateForStallCount(20).id);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [assignVendorId, setAssignVendorId] = useState("");
  const [formError, setFormError] = useState("");
  const [managementError, setManagementError] = useState("");
  const [success, setSuccess] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [isLoadingExhibitions, setIsLoadingExhibitions] = useState(true);
  const [isLoadingManagement, setIsLoadingManagement] = useState(false);

  const loadExhibitions = async () => {
    setIsLoadingExhibitions(true);
    try {
      const response = await getAdminExhibitions();
      setExhibitions(response);
      setSelectedExhibitionId((current) => (response.some((exhibition) => exhibition.id === current) ? current : response[0]?.id || ""));
      setManagementError("");
    } catch (errorValue) {
      setManagementError(errorValue instanceof Error ? errorValue.message : "Could not load exhibitions.");
    } finally {
      setIsLoadingExhibitions(false);
    }
  };

  const loadManagement = async (exhibitionId: string) => {
    if (!exhibitionId) {
      setStalls([]);
      setRequests([]);
      setSelectedStallId("");
      setIsLoadingManagement(false);
      return;
    }
    setIsLoadingManagement(true);
    try {
      const [stallResponse, vendorResponse, requestResponse] = await Promise.all([
        getAdminExhibitionStalls(exhibitionId).catch(async (errorValue) => {
          if (!isApiNotFoundError(errorValue)) throw errorValue;
          const allStalls = await getAdminStalls();
          return allStalls.filter((stall) => stall.exhibitionId === exhibitionId);
        }),
        getAdminVendors(),
        getExhibitionVendorRequests(exhibitionId).catch((errorValue) => {
          if (!isApiNotFoundError(errorValue)) throw errorValue;
          return [] as VendorExhibitionRequest[];
        })
      ]);
      setStalls(stallResponse);
      setVendors(vendorResponse);
      setRequests(requestResponse);
      setSelectedStallId((current) => (stallResponse.some((stall) => stall.id === current) ? current : stallResponse[0]?.id || ""));
      setAssignVendorId("");
      setManagementError("");
    } catch (errorValue) {
      setStalls([]);
      setRequests([]);
      setSelectedStallId("");
      setManagementError(errorValue instanceof Error ? errorValue.message : "Could not load this exhibition.");
    } finally {
      setIsLoadingManagement(false);
    }
  };

  useEffect(() => {
    loadExhibitions();
  }, []);

  useEffect(() => {
    loadManagement(selectedExhibitionId);
  }, [selectedExhibitionId]);

  const selectedExhibition = exhibitions.find((exhibition) => exhibition.id === selectedExhibitionId) ?? null;
  const selectedStall = stalls.find((stall) => stall.id === selectedStallId) ?? null;
  const approvedVendors = vendors.filter((vendor) => vendor.status === "approved");
  const acceptedVendorIds = new Set(requests.filter((request) => request.status === "accepted").map((request) => request.vendor_id));
  const assignableVendors = approvedVendors.filter((vendor) => acceptedVendorIds.has(vendor.id));
  const assignedStalls = stalls.filter((stall) => stall.assignedVendorId || stall.vendorId).length;
  const createStallCount = Number(stallCount || 0);
  const selectedMapTemplate = getMapTemplate(mapTemplateId);
  const mapTemplateCapacityOk = !createStallCount || validateMapTemplateCapacity(mapTemplateId, createStallCount);

  const reloadSelected = async () => {
    await loadExhibitions();
    await loadManagement(selectedExhibitionId);
  };

  const lifecycleDone = { start: "The exhibition is live.", pause: "The exhibition is paused.", resume: "The exhibition is live again.", end: "The exhibition has ended.", cancel: "The exhibition is cancelled." };

  const runLifecycleAction = async (action: "start" | "pause" | "resume" | "end" | "cancel") => {
    if (!selectedExhibition) return;
    if ((action === "end" || action === "cancel") && !window.confirm(`${action === "end" ? "End" : "Cancel"} "${selectedExhibition.title}"? Its stalls and live rooms will close.`)) return;
    setManagementError("");
    setSuccess("");
    try {
      const actions = {
        start: startExhibition,
        pause: pauseExhibition,
        resume: resumeExhibition,
        end: endExhibition,
        cancel: cancelExhibition
      };
      await actions[action](selectedExhibition.id);
      setSuccess(`${lifecycleDone[action]}`);
      await reloadSelected();
    } catch (errorValue) {
      setManagementError(errorValue instanceof Error ? errorValue.message : `Could not ${action} exhibition.`);
    }
  };

  const createExhibition = async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setFormError("");
      setSuccess("");
      const count = Number(stallCount);
      if (!Number.isInteger(count) || count < 1) {
        setFormError("Enter how many stalls you need.");
        return;
      }
      if (!validateMapTemplateCapacity(mapTemplateId, count)) {
        setFormError(`This size holds up to ${selectedMapTemplate.maxStalls} stalls.`);
        return;
      }
      try {
        const response = await createAdminExhibition({
          title,
          description,
          category,
          banner_image_url: bannerUrl || undefined,
          stall_count: count,
          mapTemplateId,
          start_at: startAt ? new Date(startAt).toISOString() : undefined,
          end_at: endAt ? new Date(endAt).toISOString() : undefined,
          status: startAt && endAt ? "scheduled" : "draft"
        });
        setTitle("");
        setDescription("");
        setBannerUrl("");
        setStallCount("");
        setMapTemplateId(getTemplateForStallCount(20).id);
        setStartAt("");
        setEndAt("");
        setSuccess(`${response.exhibition.title} is created with ${response.stalls_created} stalls.`);
        await loadExhibitions();
        setSelectedExhibitionId(response.exhibition.id);
      setIsCreating(false);
      } catch (errorValue) {
        setFormError(errorValue instanceof Error ? errorValue.message : "Could not create the exhibition.");
      }
  };

  const runManagement = async (done: string, action: () => Promise<unknown>) => {
    setManagementError("");
    setSuccess("");
    try {
      await action();
      setSuccess(done);
      await loadManagement(selectedExhibitionId);
    } catch (errorValue) {
      setManagementError(errorValue instanceof Error ? errorValue.message : "Could not save that change.");
    }
  };

  const status = selectedExhibition?.status;
  const lifecycleActions = ([
    ["start", "Start now", status === "draft" || status === "scheduled"],
    ["pause", "Pause", status === "live"],
    ["resume", "Resume", status === "paused"],
    ["end", "End", status === "live" || status === "paused"],
    ["cancel", "Cancel", status === "draft" || status === "scheduled"]
  ] as const).filter(([, , available]) => available);

  return (
    <RoleShell role="admin">
      <WorkspacePage title="Exhibitions" action={<button type="button" onClick={() => setIsCreating((open) => !open)} aria-expanded={isCreating} className={buttonStyles(isCreating ? "secondary" : "primary")}>{isCreating ? "Close form" : "Create exhibition"}</button>}>
        <ActionMessage message={success} error={managementError} />

        {isCreating ? (
          <form onSubmit={createExhibition} className="app-card mb-5 p-5 sm:p-6">
            <h2 className="text-lg font-bold">New exhibition</h2>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="grid content-start gap-4">
                <Field label="Name"><input value={title} onChange={(event) => setTitle(event.target.value)} required className={fieldClass} /></Field>
                <Field label="Description"><textarea value={description} onChange={(event) => setDescription(event.target.value)} className={cn(fieldClass, "min-h-28")} /></Field>
                <Field label="Category"><input value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Festive wear" className={fieldClass} /></Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Starts"><input value={startAt} onChange={(event) => setStartAt(event.target.value)} type="datetime-local" className={fieldClass} /></Field>
                  <Field label="Ends"><input value={endAt} onChange={(event) => setEndAt(event.target.value)} type="datetime-local" className={fieldClass} /></Field>
                </div>
              </div>
              <div className="grid content-start gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Number of stalls"><input value={stallCount} onChange={(event) => setStallCount(event.target.value.replace(/\D/g, ""))} required inputMode="numeric" className={fieldClass} /></Field>
                  <Field label="Size">
                    <select value={mapTemplateId} onChange={(event) => setMapTemplateId(event.target.value)} className={fieldClass}>
                      {MAP_TEMPLATE_OPTIONS.map((template) => <option key={template.id} value={template.id}>Up to {template.maxStalls} stalls</option>)}
                    </select>
                  </Field>
                </div>
                {mapTemplateCapacityOk ? null : <Notice tone="error">This size holds up to {selectedMapTemplate.maxStalls} stalls. Pick a bigger size or fewer stalls.</Notice>}
                <ImageCropUpload uploadType="exhibition_banner" preset="advertisement" value={bannerUrl} onUploaded={setBannerUrl} label="Banner" />
              </div>
            </div>
            {formError ? <Notice tone="error" className="mt-4">{formError}</Notice> : null}
            <button disabled={!mapTemplateCapacityOk} className={buttonStyles("primary", "mt-5 max-sm:w-full")}>{startAt && endAt ? "Create and schedule" : "Save as draft"}</button>
          </form>
        ) : null}

        {isLoadingExhibitions && !exhibitions.length ? (
          <AppLoadingState rows={3} />
        ) : !exhibitions.length ? (
          managementError ? null : <AppEmptyState icon={CalendarDays} title="No exhibitions yet" description="Create one, then vendors can ask for a stall." actionLabel="Create exhibition" onAction={() => setIsCreating(true)} />
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
            <Field label="Exhibition" className="lg:hidden">
              <select value={selectedExhibitionId} onChange={(event) => setSelectedExhibitionId(event.target.value)} className={fieldClass}>
                {exhibitions.map((exhibition) => <option key={exhibition.id} value={exhibition.id}>{exhibition.title}</option>)}
              </select>
            </Field>
            <ul aria-label="Exhibitions" className="hidden gap-2 lg:grid">
              {exhibitions.map((exhibition) => {
                const isSelected = exhibition.id === selectedExhibitionId;
                return (
                  <li key={exhibition.id}>
                    <button type="button" aria-pressed={isSelected} onClick={() => setSelectedExhibitionId(exhibition.id)} className={cn("w-full rounded-card border p-4 text-left", isSelected ? "border-primary bg-secondary" : "border-border bg-card hover:border-primary")}>
                      <span className="block font-semibold leading-5">{exhibition.title}</span>
                      <span className="mb-2 mt-1 block text-sm text-muted-foreground">{formatEventDates(exhibition.startDate, exhibition.endDate)}</span>
                      <AppStatusPill status={eventStatus(exhibition.status)} className="!bg-card" />
                    </button>
                  </li>
                );
              })}
            </ul>

            {selectedExhibition ? (
              <div className="grid min-w-0 gap-5">
                <AppCard className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-xl font-bold">{selectedExhibition.title}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">{formatEventDates(selectedExhibition.startDate, selectedExhibition.endDate)}{selectedExhibition.category ? ` · ${selectedExhibition.category}` : ""}</p>
                      <p className="text-sm text-muted-foreground">{assignedStalls} of {stalls.length} stalls taken</p>
                    </div>
                    <AppStatusPill status={eventStatus(selectedExhibition.status)} />
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {lifecycleActions.map(([action, label]) => <button key={action} type="button" onClick={() => void runLifecycleAction(action)} className={buttonStyles(action === "end" || action === "cancel" ? "danger" : "primary")}>{label}</button>)}
                    <Link href={`/exhibition/${selectedExhibition.id}`} className={buttonStyles("secondary")}>View page</Link>
                  </div>
                </AppCard>

                <AppCard className="p-5">
                  <SectionTitle title="Requests to join" />
                  {isLoadingManagement ? (
                    <AppLoadingState rows={1} />
                  ) : requests.length ? (
                    <ul className="divide-y divide-border">
                      {requests.map((request) => (
                        <li key={request.id} className="flex flex-wrap items-center gap-3 py-3">
                          <div className="min-w-0 flex-1 basis-48">
                            <p className="font-semibold">{request.vendorName ?? "Vendor"}</p>
                            {request.message ? <p className="text-sm leading-5 text-muted-foreground">{request.message}</p> : null}
                          </div>
                          {request.status === "pending" ? (
                            <div className="flex gap-2">
                              <button type="button" onClick={() => void runManagement("Request accepted. You can now give them a stall.", () => acceptVendorRequest(selectedExhibitionId, request.id))} className={buttonStyles("primary", "!px-4")} aria-label={`Accept ${request.vendorName ?? "vendor"}`}>Accept</button>
                              <button type="button" onClick={() => void runManagement("Request declined.", () => denyVendorRequest(selectedExhibitionId, request.id, "Declined by the team."))} className={buttonStyles("secondary", "!px-4")} aria-label={`Decline ${request.vendorName ?? "vendor"}`}>Decline</button>
                            </div>
                          ) : <AppStatusPill status={request.status} />}
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-sm text-muted-foreground">No vendors have asked to join yet.</p>}
                </AppCard>

                <AppCard data-tour-id="admin-stalls-list" className="p-5">
                  <SectionTitle title="Stalls" description="Pick a stall to give it to a vendor." />
                  {isLoadingManagement ? (
                    <AppLoadingState rows={2} />
                  ) : stalls.length ? (
                    <>
                      <StallGrid stalls={stalls} selectedId={selectedStallId} onSelect={(id) => { setSelectedStallId(id); setAssignVendorId(""); }} />
                      {selectedStall ? (
                        <StallAssignment
                          stall={selectedStall}
                          vendors={assignableVendors}
                          vendorId={assignVendorId}
                          onVendorChange={setAssignVendorId}
                          onAssign={() => void runManagement("Stall assigned.", () => assignVendorToStall(selectedStall.id, assignVendorId))}
                          onRemove={() => void runManagement("Vendor removed from the stall.", () => removeVendorFromStall(selectedStall.id))}
                        />
                      ) : null}
                    </>
                  ) : <p className="text-sm text-muted-foreground">This exhibition has no stalls.</p>}
                </AppCard>
              </div>
            ) : null}
          </div>
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

function StallGrid({ stalls, selectedId, onSelect }: { stalls: Stall[]; selectedId: string; onSelect: (id: string) => void }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {stalls.map((stall) => (
        <li key={stall.id}>
          <button type="button" aria-pressed={stall.id === selectedId} onClick={() => onSelect(stall.id)} className={cn("flex min-h-16 w-full items-center justify-between gap-2 rounded-control border px-4 py-2.5 text-left text-sm", stall.id === selectedId ? "border-primary bg-secondary" : "border-border hover:border-primary")}>
            <span className="min-w-0">
              <span className="block truncate font-semibold">{stallLabel(stall)}</span>
              <span className="block truncate text-muted-foreground">{stallVendor(stall) || "No vendor"}</span>
            </span>
            {stall.status === "live" || stall.liveStatus === "live" ? <AppStatusPill status="live" /> : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

function StallAssignment({ stall, vendors, vendorId, onVendorChange, onAssign, onRemove }: { stall: Stall; vendors: Vendor[]; vendorId: string; onVendorChange: (id: string) => void; onAssign: () => void; onRemove: () => void }) {
  const vendorName = stallVendor(stall);
  const isTaken = Boolean(stall.assignedVendorId || stall.vendorId);
  return (
    <div data-tour-id="admin-assign-vendor" className="mt-4 rounded-control border border-border bg-muted p-4">
      <h3 className="font-semibold">{stallLabel(stall)}</h3>
      {isTaken ? (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">Taken by <b>{vendorName || "a vendor"}</b></p>
          <button type="button" onClick={() => { if (window.confirm(`Remove ${vendorName || "this vendor"} from ${stallLabel(stall)}?`)) onRemove(); }} className={buttonStyles("danger")}>Remove vendor</button>
        </div>
      ) : vendors.length ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select value={vendorId} onChange={(event) => onVendorChange(event.target.value)} aria-label="Vendor" className={cn(fieldClass, "sm:max-w-xs")}>
            <option value="">Choose a vendor</option>
            {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.displayName || vendor.businessName}</option>)}
          </select>
          <button type="button" disabled={!vendorId} onClick={onAssign} className={buttonStyles("primary")}>Give stall</button>
        </div>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">No vendors are waiting for a stall. Accept a request to join first.</p>
      )}
    </div>
  );
}

export function AdminVendorsPageContent() {
  const [vendors, setVendors] = useState<Awaited<ReturnType<typeof getAdminVendors>>>([]);
  const [selectedVendorId, setSelectedVendorId] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingVendor, setIsUpdatingVendor] = useState(false);

  const loadVendors = async () => {
    setIsLoading(true);
    try {
      const response = await getAdminVendors();
      setVendors(response);
      setSelectedVendorId((current) => {
        if (response.some((vendor) => vendor.id === current)) return current;
        return response.find((vendor) => vendor.status === "pending")?.id ?? response[0]?.id ?? "";
      });
      setError("");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load vendors.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadVendors();
  }, []);

  const selectedVendor = vendors.find((vendor) => vendor.id === selectedVendorId) ?? null;

  useEffect(() => {
    setRejectionReason(selectedVendor?.correctionReason ?? selectedVendor?.rejectionReason ?? "");
  }, [selectedVendor?.id, selectedVendor?.correctionReason, selectedVendor?.rejectionReason]);

  const updateVendor = async (status: "approved" | "changes_requested" | "rejected") => {
    if (!selectedVendor) return;
    if (status !== "approved" && !rejectionReason.trim()) {
      setError("Write a message first, so the vendor knows what to do.");
      return;
    }
    if (status === "rejected" && !window.confirm(`Reject ${selectedVendor.displayName || selectedVendor.businessName}?`)) return;
    setIsUpdatingVendor(true);
    setError("");
    setMessage("");
    try {
      const updated = status === "approved"
        ? await approveAdminVendor(selectedVendor.id)
        : status === "changes_requested"
          ? await requestAdminVendorCorrections(selectedVendor.id, rejectionReason)
          : await rejectAdminVendor(selectedVendor.id, rejectionReason);
      setVendors((current) => current.map((vendor) => vendor.id === updated.id ? updated : vendor));
      setMessage(status === "approved" ? "Vendor approved. You can now give them a stall." : status === "rejected" ? "Application rejected." : "Sent back to the vendor for changes.");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not update the vendor.");
    } finally {
      setIsUpdatingVendor(false);
    }
  };

  const whatsappHref = selectedVendor?.whatsapp?.startsWith("http")
    ? selectedVendor.whatsapp
    : selectedVendor?.whatsapp
      ? `https://wa.me/${selectedVendor.whatsapp.replace(/\D/g, "")}`
      : undefined;

  const visibleVendors = vendors.filter((vendor) => filter === "all" || vendor.status === filter);

  return (
    <RoleShell role="admin">
      <WorkspacePage title="Vendors" description="Read each application, then approve it or send it back with a message." action={<Link href="/admin/vendors/add" className={buttonStyles("primary")}>Set up stalls</Link>}>
        <ActionMessage message={message} error={error} />
        {isLoading && !vendors.length ? (
          <AppLoadingState rows={3} />
        ) : vendors.length ? (
          <div className="grid items-start gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
            <div className="min-w-0 lg:sticky lg:top-6">
              <select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Show vendors" className={fieldClass}>
                {[["all", "All vendors"], ["pending", "To review"], ["changes_requested", "Changes requested"], ["approved", "Approved"], ["rejected", "Rejected"]].map(([value, label]) => <option key={value} value={value}>{label} ({value === "all" ? vendors.length : vendors.filter((vendor) => vendor.status === value).length})</option>)}
              </select>
              <select value={selectedVendorId} onChange={(event) => setSelectedVendorId(event.target.value)} aria-label="Vendor" className={cn(fieldClass, "mt-3 lg:hidden")}>
                {selectedVendor && !visibleVendors.includes(selectedVendor) ? <option value={selectedVendor.id}>{selectedVendor.displayName || selectedVendor.businessName}</option> : null}
                {visibleVendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.displayName || vendor.businessName}</option>)}
              </select>
              <ul aria-label="Vendors" className="mt-3 hidden max-h-[70vh] gap-2 overflow-y-auto lg:grid">
                {visibleVendors.map((vendor) => {
                  const isSelected = vendor.id === selectedVendorId;
                  return (
                    <li key={vendor.id}>
                      <button type="button" aria-pressed={isSelected} onClick={() => setSelectedVendorId(vendor.id)} className={cn("w-full rounded-control border px-4 py-3 text-left", isSelected ? "border-primary bg-secondary" : "border-border bg-card hover:border-primary")}>
                        <span className="mb-2 block truncate text-sm font-semibold">{vendor.displayName || vendor.businessName}</span>
                        <AppStatusPill status={vendor.status} className="!bg-card" />
                      </button>
                    </li>
                  );
                })}
                {visibleVendors.length ? null : <li className="p-3 text-sm text-muted-foreground">None here.</li>}
              </ul>
            </div>

            {selectedVendor ? (
              <div className="grid min-w-0 items-start gap-5 2xl:grid-cols-[minmax(0,1fr)_320px]">
                <AppCard className="min-w-0 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-5">
                    <div className="min-w-0">
                      <h2 className="break-words text-xl font-bold">{selectedVendor.displayName || selectedVendor.businessName}</h2>
                      <p className="mt-1 text-sm text-muted-foreground">Applied {formatDate(selectedVendor.createdAt) || "on an unknown date"}{(selectedVendor.applicationRevision ?? 1) > 1 ? ` · version ${selectedVendor.applicationRevision}` : ""}</p>
                    </div>
                    <AppStatusPill status={selectedVendor.status} />
                  </div>
                  <ApplicationSection title="Business">
                    <ApplicationField label="Owner" value={selectedVendor.ownerName} />
                    <ApplicationField label="Business name" value={selectedVendor.businessName} />
                    <ApplicationField label="Category" value={selectedVendor.businessCategory} />
                    <ApplicationField label="Sells" value={selectedVendor.productCategories?.join(", ")} />
                    <ApplicationField label="Description" value={selectedVendor.businessDescription} wide />
                  </ApplicationSection>
                  <ApplicationSection title="Contact">
                    <ApplicationField label={selectedVendor.emailVerified ? "Email (verified)" : "Email (not verified)"} value={selectedVendor.email} href={selectedVendor.email ? `mailto:${selectedVendor.email}` : undefined} />
                    <ApplicationField label="Phone" value={selectedVendor.phone} href={selectedVendor.phone ? `tel:${selectedVendor.phone}` : undefined} />
                    <ApplicationField label="WhatsApp" value={selectedVendor.whatsapp} href={whatsappHref} />
                    <ApplicationField label="Instagram" value={selectedVendor.instagram} href={selectedVendor.instagram} />
                    <ApplicationField label="Website" value={selectedVendor.website} href={selectedVendor.website} />
                    <ApplicationField label="Address" value={[selectedVendor.address, selectedVendor.city, selectedVendor.state, selectedVendor.pincode].filter(Boolean).join(", ")} wide />
                  </ApplicationSection>
                  <ApplicationSection title="Registration numbers">
                    <ApplicationField label="GST" value={selectedVendor.gstNumber} />
                    <ApplicationField label="PAN" value={selectedVendor.panNumber} />
                    <ApplicationField label="FSSAI" value={selectedVendor.fssaiNumber} />
                  </ApplicationSection>
                  <ApplicationSection title="Payouts">
                    <ApplicationField label="UPI ID" value={selectedVendor.upiId} />
                    <ApplicationField label="Bank account" value={selectedVendor.bankAccountNumber} />
                    <ApplicationField label="IFSC" value={selectedVendor.ifsc} />
                    <ApplicationField label="Our commission" value={`${selectedVendor.commissionRate}%`} />
                  </ApplicationSection>
                  {selectedVendor.correctionRequestedAt || selectedVendor.resubmittedAt || selectedVendor.approvedAt || selectedVendor.rejectionReason ? <ApplicationSection title="History">
                    <ApplicationField label="Changes requested" value={formatDate(selectedVendor.correctionRequestedAt, true)} />
                    <ApplicationField label="Sent again" value={formatDate(selectedVendor.resubmittedAt, true)} />
                    <ApplicationField label="Approved" value={formatDate(selectedVendor.approvedAt, true)} />
                    <ApplicationField label="Last message" value={selectedVendor.correctionReason || selectedVendor.rejectionReason} wide />
                  </ApplicationSection> : null}
                </AppCard>

                <AppCard className="p-5 2xl:sticky 2xl:top-6">
                  <h2 className="text-lg font-bold">Your decision</h2>
                  {selectedVendor.status === "approved" ? (
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">Approved{selectedVendor.approvedAt ? ` on ${formatDate(selectedVendor.approvedAt)}` : ""}. To take back access, reject the vendor with a message.</p>
                  ) : null}
                  {selectedVendor.status === "approved" ? <Link href={`/admin/vendors/add?vendor=${encodeURIComponent(selectedVendor.id)}`} className={buttonStyles("primary", "mt-4 w-full")}>Give a stall and setup link</Link> : null}
                  <Field label="Message to the vendor" hint="Needed when you ask for changes or reject." className="mt-4">
                    <textarea value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} className={cn(fieldClass, "min-h-28")} />
                  </Field>
                  <div className="mt-4 grid gap-2">
                    {selectedVendor.status === "approved" ? null : <button type="button" onClick={() => void updateVendor("approved")} disabled={isUpdatingVendor} className={buttonStyles("primary")}>{isUpdatingVendor ? "Saving…" : "Approve"}</button>}
                    {selectedVendor.status === "approved" || selectedVendor.status === "changes_requested" ? null : <button type="button" onClick={() => void updateVendor("changes_requested")} disabled={isUpdatingVendor} className={buttonStyles("secondary")}>Ask for changes</button>}
                    {selectedVendor.status === "rejected" ? null : <button type="button" onClick={() => void updateVendor("rejected")} disabled={isUpdatingVendor} className={buttonStyles("danger")}>Reject</button>}
                  </div>
                </AppCard>
              </div>
            ) : null}
          </div>
        ) : error ? null : (
          <AppEmptyState icon={UserPlus} title="No vendors yet" description="Applications show up here when businesses sign up." />
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

function ApplicationSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-border py-5 last:pb-0">
      <h3 className="font-bold">{title}</h3>
      <dl className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function ApplicationField({ label, value, href, wide = false }: { label: string; value?: string | null; href?: string; wide?: boolean }) {
  const isExternal = Boolean(href?.startsWith("http"));
  return (
    <div className={cn("min-w-0 text-sm", wide && "sm:col-span-2")}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 break-words leading-6", value ? "font-semibold" : "text-muted-foreground")}>
        {!value ? "Not given" : href ? <a href={href} target={isExternal ? "_blank" : undefined} rel={isExternal ? "noreferrer" : undefined} className="inline-flex min-h-8 items-center break-all text-primary hover:underline">{value}</a> : value}
      </dd>
    </div>
  );
}

export function AdminStallsPageContent() {
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [selectedExhibitionId, setSelectedExhibitionId] = useState("");
  const [selectedStallId, setSelectedStallId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [requests, setRequests] = useState<VendorExhibitionRequest[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingRequests, setIsLoadingRequests] = useState(false);

  const approvedVendors = vendors.filter((vendor) => vendor.status === "approved");
  const selectedExhibitionStalls = selectedExhibitionId ? stalls.filter((stall) => stall.exhibitionId === selectedExhibitionId) : stalls;
  const selectedStall = stalls.find((stall) => stall.id === selectedStallId) ?? null;
  const assignedStalls = selectedExhibitionStalls.filter((stall) => stall.assignedVendorId || stall.vendorId).length;
  const acceptedVendorIds = new Set(requests.filter((request) => request.status === "accepted").map((request) => request.vendor_id));
  const assignableVendors = approvedVendors.filter((vendor) => {
    if (!acceptedVendorIds.has(vendor.id)) return false;
    return !selectedExhibitionStalls.some((stall) => stall.id !== selectedStallId && (stall.assignedVendorId === vendor.id || stall.vendorId === vendor.id));
  });

  const loadStallData = async () => {
    setIsLoading(true);
    setError("");
    try {
      const [stallResponse, vendorResponse, exhibitionResponse] = await Promise.all([
        getAdminStalls(),
        getAdminVendors(),
        getAdminExhibitions()
      ]);
      setStalls(stallResponse);
      setVendors(vendorResponse);
      setExhibitions(exhibitionResponse);
      const nextExhibitionId = exhibitionResponse.some((exhibition) => exhibition.id === selectedExhibitionId)
        ? selectedExhibitionId
        : exhibitionResponse[0]?.id || "";
      setSelectedExhibitionId(nextExhibitionId);
      setSelectedStallId((current) => (stallResponse.some((stall) => stall.id === current) ? current : ""));
      setVendorId((current) => {
        const approved = vendorResponse.filter((vendor) => vendor.status === "approved");
        return approved.some((vendor) => vendor.id === current) ? current : "";
      });
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load stalls.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    Promise.all([getAdminStalls(), getAdminVendors(), getAdminExhibitions()])
      .then(([stallResponse, vendorResponse, exhibitionResponse]) => {
        if (!active) return;
        setStalls(stallResponse);
        setVendors(vendorResponse);
        setExhibitions(exhibitionResponse);
        setSelectedExhibitionId(exhibitionResponse[0]?.id ?? "");
        setSelectedStallId("");
        setVendorId("");
        setError("");
      })
      .catch((errorValue) => {
        if (active) setError(errorValue instanceof Error ? errorValue.message : "Could not load stalls.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedExhibitionId) {
      setRequests([]);
      setSelectedStallId("");
      return;
    }
    let active = true;
    setIsLoadingRequests(true);
    getExhibitionVendorRequests(selectedExhibitionId)
      .then((response) => {
        if (!active) return;
        setRequests(response);
        setVendorId("");
        setSelectedStallId((current) => {
          const currentBelongsToExhibition = stalls.some((stall) => stall.exhibitionId === selectedExhibitionId && stall.id === current);
          return currentBelongsToExhibition ? current : "";
        });
      })
      .catch((errorValue) => {
        if (!active) return;
        if (isApiNotFoundError(errorValue)) {
          setRequests([]);
          return;
        }
        setError(errorValue instanceof Error ? errorValue.message : "Could not load who has asked to join.");
      })
      .finally(() => {
        if (active) setIsLoadingRequests(false);
      });
    return () => {
      active = false;
    };
  }, [selectedExhibitionId, stalls]);

  const runAction = async (done: string, action: () => Promise<unknown>) => {
    setError("");
    setSuccess("");
    try {
      await action();
      await loadStallData();
      setVendorId("");
      setSuccess(done);
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not save that change.");
    }
  };

  return (
    <RoleShell role="admin">
      <WorkspacePage title="Stalls" description="Give each stall to a vendor who has been accepted into the exhibition.">
        <ActionMessage message={success} error={error} />
        {isLoading && !exhibitions.length ? (
          <AppLoadingState rows={3} />
        ) : !exhibitions.length ? (
          error ? null : <AppEmptyState icon={CalendarDays} title="No exhibitions yet" description="Stalls are made when you create an exhibition." actionHref="/admin/exhibitions" actionLabel="Create exhibition" />
        ) : (
          <>
            <Field label="Exhibition" className="mb-5 max-w-md">
              <select value={selectedExhibitionId} onChange={(event) => { setSelectedExhibitionId(event.target.value); setSelectedStallId(""); setVendorId(""); }} className={fieldClass}>
                {exhibitions.map((exhibition) => <option key={exhibition.id} value={exhibition.id}>{exhibition.title}</option>)}
              </select>
            </Field>
            {selectedExhibitionStalls.length ? (
              <AppCard className="p-5">
                <SectionTitle title={`${assignedStalls} of ${selectedExhibitionStalls.length} stalls taken`} description="Pick a stall to give it to a vendor or free it up." />
                <StallGrid stalls={selectedExhibitionStalls} selectedId={selectedStallId} onSelect={(id) => { setSelectedStallId(id); setVendorId(""); }} />
                {selectedStall && !isLoadingRequests ? (
                  <StallAssignment
                    stall={selectedStall}
                    vendors={assignableVendors}
                    vendorId={vendorId}
                    onVendorChange={setVendorId}
                    onAssign={() => void runAction("Stall assigned.", () => assignVendorToStall(selectedStall.id, vendorId))}
                    onRemove={() => void runAction("Vendor removed from the stall.", () => removeVendorFromStall(selectedStall.id))}
                  />
                ) : null}
              </AppCard>
            ) : (
              <AppEmptyState icon={Boxes} title="This exhibition has no stalls" actionHref="/admin/exhibitions" actionLabel="Go to exhibitions" />
            )}
          </>
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

const paymentMethodLabels: Record<string, string> = { cod: "Cash on delivery", upi: "UPI", card: "Card", "net banking": "Net banking" };

export function AdminOrdersPageContent() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadOrders = async () => {
    setIsLoading(true);
    try {
      const response = await getAdminOrders();
      setOrders(response);
      setError("");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load orders.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  const markPaid = async (order: Order, paid: boolean) => {
    setSavingId(order.id);
    try {
      const updated = await setOrderPaid(order.id, paid);
      setOrders((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setError("");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not update the payment.");
    } finally {
      setSavingId("");
    }
  };

  const paidOrders = orders.filter((order) => order.paymentStatus === "paid").length;
  const openOrders = orders.filter((order) => !closedOrderStatuses.includes(order.orderStatus)).length;
  const revenue = orders
    .filter((order) => order.paymentStatus === "paid")
    .reduce((sum, order) => sum + order.totalAmount, 0);

  return (
    <RoleShell role="admin">
      <WorkspacePage title="Orders">
        <ActionMessage error={error} />
        {error && !orders.length ? null : <StatRow
          loading={isLoading}
          items={[
            { label: "All orders", value: orders.length },
            { label: "Still open", value: openOrders },
            { label: "Paid", value: paidOrders },
            { label: "Paid sales", value: formatPrice(revenue) }
          ]}
        />}
        {isLoading ? (
          <AppLoadingState rows={4} className="mt-5" />
        ) : orders.length ? (
          <div className="app-card mt-5 overflow-hidden">
            <table className="w-full text-left text-sm max-lg:block">
              <thead className="border-b border-border bg-muted text-muted-foreground max-lg:hidden">
                <tr>{["Order", "Items", "Vendor", "Total", "Payment", "Status", "Arriving"].map((heading) => <th key={heading} scope="col" className="px-4 py-3 font-semibold">{heading}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-border max-lg:block">
                {orders.map((order) => (
                  <tr key={order.id} className="align-top max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:gap-x-3 max-lg:gap-y-1 max-lg:p-4">
                    <td className="lg:px-4 lg:py-3.5"><span className="block whitespace-nowrap font-semibold">{shortOrderId(order.id)}</span><span className="whitespace-nowrap text-muted-foreground">{formatDate(order.createdAt)}</span></td>
                    <td className="max-lg:order-1 max-lg:col-span-2 lg:px-4 lg:py-3.5">{order.items.map((item) => `${item.title} × ${item.quantity}`).join(", ")}</td>
                    <td className="max-lg:order-2 max-lg:col-span-2 max-lg:text-muted-foreground lg:px-4 lg:py-3.5">{order.vendorName || order.items[0]?.vendorName || "Unknown"}</td>
                    <td className="font-semibold tabular-nums max-lg:text-right lg:px-4 lg:py-3.5">{formatPrice(order.totalAmount)}</td>
                    <td className="max-lg:order-3 lg:px-4 lg:py-3">
                      <span className="flex flex-wrap items-center gap-x-2">
                        <AppStatusPill status={order.paymentStatus === "pending" ? "unpaid" : order.paymentStatus} />
                        {order.paymentStatus !== "paid" && order.orderStatus === "cancelled" ? null : (
                          <button
                            type="button"
                            disabled={Boolean(savingId)}
                            onClick={() => void markPaid(order, order.paymentStatus !== "paid")}
                            className="inline-flex min-h-11 items-center whitespace-nowrap font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground lg:min-h-8"
                          >
                            {savingId === order.id ? "Saving…" : order.paymentStatus === "paid" ? "Undo" : "Mark as paid"}
                            <span className="sr-only">{order.paymentStatus === "paid" ? " payment" : ""} for order {shortOrderId(order.id)}</span>
                          </button>
                        )}
                      </span>
                      {order.paymentMethod ? <span className="block text-muted-foreground">{paymentMethodLabels[order.paymentMethod] ?? order.paymentMethod}</span> : null}
                    </td>
                    <td className="max-lg:order-3 lg:px-4 lg:py-3"><AppStatusPill status={order.orderStatus} /></td>
                    <td className="text-muted-foreground max-lg:order-4 max-lg:col-span-2 lg:px-4 lg:py-3.5"><span className="lg:hidden">Arriving: </span>{formatDelivery(order.estimatedDelivery)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : error ? null : (
          <AppEmptyState className="mt-5" icon={ReceiptText} title="No orders yet" description="Orders show up here as soon as shoppers check out." />
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

export function AdminAnalyticsPageContent() {
  const [analytics, setAnalytics] = useState<Awaited<ReturnType<typeof getAdminAnalytics>> | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadAnalytics = async () => {
    setIsLoading(true);
    try {
      const response = await getAdminAnalytics();
      setAnalytics(response);
      setError("");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load analytics.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  return (
    <RoleShell role="admin">
      <WorkspacePage title="Analytics">
        {error ? <Notice tone="error" className="mb-4">{error} <button type="button" onClick={() => void loadAnalytics()} className="min-h-8 font-semibold underline">Try again</button></Notice> : null}
        {!analytics ? (
          isLoading ? <AppLoadingState rows={3} /> : null
        ) : (
          <div className="grid gap-5">
            <StatRow
              items={[
                { label: "Sales", value: formatPrice(analytics.revenue) },
                { label: "Orders", value: analytics.orders, helper: `${analytics.conversionRate ?? "0%"} of visitors bought` },
                { label: "Live visitors", value: analytics.totalVisitors, helper: `${analytics.liveSessions} live ${analytics.liveSessions === 1 ? "room" : "rooms"}` },
                { label: "Active stalls", value: analytics.activeStalls, helper: analytics.topStall ? `Busiest: ${analytics.topStall}` : undefined }
              ]}
            />
            <div className="grid items-start gap-5 xl:grid-cols-2">
              <AppCard className="p-5">
                <SectionTitle title="Sales by vendor" />
                {analytics.vendorPerformance?.length ? <VendorSales vendors={analytics.vendorPerformance} /> : <AppEmptyState compact icon={Store} title="No sales yet" className="!border-0" />}
              </AppCard>
              <AppCard className="p-5">
                <SectionTitle title="Latest orders" action={<Link href="/admin/orders" className={textLink}>All orders</Link>} />
                {analytics.recentOrders?.length ? (
                  <ul className="divide-y divide-border">
                    {analytics.recentOrders.map((order) => (
                      <li key={order.id} className="flex items-center gap-3 py-3 text-sm">
                        <span className="min-w-0 flex-1"><span className="block font-semibold">{shortOrderId(order.id)}</span><span className="block truncate text-muted-foreground">{order.vendorName || "Unknown vendor"} · {formatDate(order.createdAt)}</span></span>
                        <AppStatusPill status={order.paymentStatus === "pending" ? "unpaid" : order.paymentStatus} />
                        <span className="font-semibold tabular-nums">{formatPrice(order.totalAmount)}</span>
                      </li>
                    ))}
                  </ul>
                ) : <AppEmptyState compact icon={Activity} title="No orders yet" className="!border-0" />}
              </AppCard>
            </div>
          </div>
        )}
      </WorkspacePage>
    </RoleShell>
  );
}
