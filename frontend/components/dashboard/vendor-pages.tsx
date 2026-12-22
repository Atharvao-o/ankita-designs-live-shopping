"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { Boxes, CalendarDays, CheckCircle2, Circle, Radio, ShoppingBag } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { LiveChatPanel } from "@/components/live/live-chat-panel";
import { LiveKitStage } from "@/components/live/livekit-stage";
import { LiveElapsedCounter } from "@/components/marketplace/live-timers";
import { formatEventDates } from "@/components/marketplace/marketplace-ui";
import { AppImage } from "@/components/ui/app-image";
import { AppCard, AppEmptyState, AppLoadingState, AppStatusPill, LiveBadge, Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, Field, SectionTitle, StatRow, fieldClass } from "@/components/ui/workspace";
import { ImageCropUpload } from "@/components/uploads/image-crop-upload";
import {
  acceptBargainGroup,
  closeBargain,
  counterBargain,
  createVendorProduct,
  deleteVendorProduct as deleteVendorProductApi,
  endVendorLive,
  getAuthMe,
  getBargainState,
  getExhibitions,
  getLiveMessages,
  getLiveSessionState,
  getVendorDashboard,
  getVendorExhibitionRequests,
  getVendorExhibitions,
  getVendorLiveAccess,
  getVendorLiveSlots,
  getVendorOrders,
  getVendorProducts,
  getVendorStall,
  isApiNotFoundError,
  getVendorSubscription,
  leaveVendorExhibition,
  patchVendorProduct,
  pinLiveProduct,
  postLiveMessage,
  requestJoinExhibition,
  startBargain,
  startVendorLive,
  updateVendorOrderStatus
} from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";
import { formatDate, shortOrderId } from "@/lib/format";
import type { BargainState, Exhibition, LiveAccessStatus, LiveKitConnection, LiveSlot, Order, Product, Stall, VendorExhibitionRequest, VendorSubscriptionState } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";

const closedOrderStatuses = ["delivered", "fulfilled", "cancelled"];

function hasUploadedBrandAsset(value?: string | null) {
  const normalized = value?.trim() ?? "";
  return Boolean(normalized) && !normalized.includes("stall-placeholder");
}

export function VendorDashboardContent() {
  const currentVendor = useExpoStore((state) => state.currentVendor);
  const setCurrentUser = useExpoStore((state) => state.setCurrentUser);
  const [dashboard, setDashboard] = useState<Awaited<ReturnType<typeof getVendorDashboard>> | null>(null);
  const [stall, setStall] = useState<Stall | null>(null);
  const [exhibition, setExhibition] = useState<Exhibition | null>(null);
  const [subscriptionState, setSubscriptionState] = useState<VendorSubscriptionState | null>(null);
  const [liveSlots, setLiveSlots] = useState<LiveSlot[]>([]);
  const [liveAccess, setLiveAccess] = useState<LiveAccessStatus | null>(null);
  const [error, setError] = useState("");
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(true);

  useEffect(() => {
    let active = true;
    setIsLoadingDashboard(true);
    Promise.all([
      getVendorDashboard(),
      getVendorStall().catch(() => null),
      getExhibitions(),
      getVendorSubscription().catch(() => null),
      getVendorLiveSlots().catch(() => []),
      getVendorLiveAccess().catch(() => null)
    ])
      .then(([dashboardResponse, stallResponse, exhibitionResponse, subscriptionResponse, liveSlotResponse, liveAccessResponse]) => {
        if (!active) return;
        const assignedStall = dashboardResponse.assignedStall ?? stallResponse;
        setDashboard(dashboardResponse);
        setStall(assignedStall);
        setSubscriptionState(subscriptionResponse);
        setLiveSlots(liveSlotResponse);
        setLiveAccess(liveAccessResponse);
        setExhibition(assignedStall ? exhibitionResponse.find((item) => item.id === assignedStall.exhibitionId) ?? null : null);
        setError("");
      })
      .catch((errorValue) => {
        if (active) setError(errorValue instanceof Error ? errorValue.message : "Could not load your dashboard.");
      })
      .finally(() => {
        if (active) setIsLoadingDashboard(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (currentVendor?.status !== "pending") {
      return;
    }

    let isActive = true;
    const refreshVendorStatus = async () => {
      try {
        const session = await getAuthMe();
        if (isActive) {
          setCurrentUser(session.user, session.token, session.vendor ?? null);
        }
      } catch {
        // Keep the existing pending state if the session refresh fails transiently.
      }
    };

    void refreshVendorStatus();
    const intervalId = window.setInterval(refreshVendorStatus, 10000);
    return () => {
      isActive = false;
      window.clearInterval(intervalId);
    };
  }, [currentVendor?.status, setCurrentUser]);

  if (currentVendor && currentVendor.status !== "approved") {
    const state = {
      pending: {
        title: "We're reviewing your application",
        text: (currentVendor.applicationRevision ?? 1) > 1 ? "Your corrections are in. This page updates by itself once we've checked them." : "This page updates by itself once you're approved. You can then join exhibitions, add products and go live."
      },
      changes_requested: { title: "Your application needs a few changes", text: "Read the message below, correct your application and send it again." },
      rejected: { title: "Your application wasn't approved", text: "Contact the Ankita Designs team if you'd like to discuss this." }
    }[currentVendor.status as string] ?? { title: "Your vendor account isn't active", text: "Contact the Ankita Designs team for help." };
    return (
      <RoleShell role="vendor">
        <WorkspacePage title={state.title} description={state.text} action={<AppStatusPill status={currentVendor.status} />}>
          <AppCard className="max-w-2xl p-5 sm:p-6">
            {currentVendor.status === "changes_requested" ? <Notice tone="warning" className="mb-5">{currentVendor.correctionReason || "Please review your application details."}</Notice> : null}
            <dl className="divide-y divide-border text-sm">
              {[["Business", currentVendor.businessName], ["Category", currentVendor.businessCategory || "Not given"], ["Last sent", formatDate(currentVendor.resubmittedAt || currentVendor.createdAt) || "Not recorded"]].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-3 first:pt-0"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>
              ))}
            </dl>
            {currentVendor.status === "changes_requested" ? <Link href="/vendor/application" className={buttonStyles("primary", "mt-4")}>Correct application</Link> : null}
          </AppCard>
        </WorkspacePage>
      </RoleShell>
    );
  }

  const stats = dashboard?.stats;
  const assignedStall = dashboard?.assignedStall ?? stall;
  const products = dashboard?.products ?? [];
  const productCount = stats?.productCount ?? products.length;
  const isLive = dashboard?.currentLiveSession?.status === "live" || dashboard?.liveSession?.status === "live";
  const viewerCount = stats?.visitors ?? dashboard?.activeViewers ?? 0;
  const upcomingSlots = liveSlots
    .filter((slot) => new Date(slot.endTime).getTime() >= Date.now() && !["cancelled", "rejected", "expired"].includes(slot.status))
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .slice(0, 3);
  const nextSlot = upcomingSlots.find((slot) => slot.status === "approved");
  const openOrders = (dashboard?.orders ?? []).filter((order) => !closedOrderStatuses.includes(order.orderStatus));
  const lowStock = products.filter((product) => product.stock <= 5).sort((a, b) => a.stock - b.stock).slice(0, 4);
  const hasBranding = hasUploadedBrandAsset(assignedStall?.bannerImage) && hasUploadedBrandAsset(assignedStall?.vendorLogo);
  const steps = [
    { label: "Get a stall in an exhibition", done: Boolean(assignedStall), href: "/vendor/exhibitions" },
    { label: "Add your banner and logo", done: hasBranding, href: "/vendor/stall" },
    { label: "Add at least 2 products", done: productCount >= 2, href: "/vendor/products" },
    { label: "Get live access", done: Boolean(isLive || liveAccess?.canGoLive || (liveAccess && !liveAccess.enforcementEnabled)), href: "/vendor/live-slots" }
  ];
  const nextStep = steps.find((step) => !step.done);
  const next = isLive
    ? { title: "You're live", text: `${viewerCount} ${viewerCount === 1 ? "person is" : "people are"} watching.`, href: "/vendor/live", label: "Open live console" }
    : nextStep
      ? { title: nextStep.label, text: "This is the next thing you need before you can sell live.", href: nextStep.href, label: "Continue" }
      : openOrders.length
        ? { title: `${openOrders.length} ${openOrders.length === 1 ? "order" : "orders"} to send`, text: "Pack them, then add the tracking number and a photo.", href: "/vendor/orders", label: "See orders" }
        : nextSlot
          ? { title: `Your next live is ${formatDate(nextSlot.startTime, true)}`, text: "Check your products before you start.", href: "/vendor/live", label: "Get ready" }
          : { title: "Book your next live", text: "Your stall is ready. Pick a time to sell live.", href: "/vendor/live-slots", label: "Request a slot" };

  return (
    <RoleShell role="vendor">
      <WorkspacePage title={dashboard?.vendor.displayName ?? currentVendor?.businessName ?? "Overview"} description={exhibition ? `Stall in ${exhibition.title}` : assignedStall || !dashboard ? undefined : "You don't have a stall yet."} action={isLive ? <LiveBadge /> : null}>
        {error ? <Notice tone="error" className="mb-4">{error}</Notice> : null}
        {isLoadingDashboard ? (
          <AppLoadingState rows={4} />
        ) : !dashboard ? null : (
          <div className="grid gap-5">
            <section className="app-card flex flex-wrap items-center justify-between gap-4 !border-primary/40 p-5 sm:p-6">
              <div>
                <p className="text-sm font-semibold text-primary">Do this next</p>
                <h2 className="mt-1 text-xl font-bold">{next.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{next.text}</p>
              </div>
              <Link data-tour-id="vendor-go-live" href={next.href} className={buttonStyles("primary", "max-sm:w-full")}>{next.label}</Link>
            </section>

            <StatRow
              data-tour-id="vendor-approval-status"
              items={[
                { label: "Paid sales", value: formatPrice(stats?.revenue ?? 0) },
                { label: "Orders", value: stats?.orderCount ?? dashboard?.orders.length ?? 0, helper: `${openOrders.length} still open` },
                { label: "Products", value: productCount },
                { label: "Watching now", value: viewerCount }
              ]}
            />

            <div className="grid items-start gap-5 xl:grid-cols-2">
              <AppCard data-tour-id="vendor-orders" className="p-5">
                <SectionTitle title="Orders to send" action={<Link href="/vendor/orders" className="inline-flex min-h-8 items-center text-sm font-semibold text-primary hover:underline">All orders</Link>} />
                {openOrders.length ? (
                  <ul className="divide-y divide-border">
                    {openOrders.slice(0, 4).map((order) => (
                      <li key={order.id}>
                        <Link href="/vendor/orders" className="flex items-center gap-3 py-3">
                          <AppImage src={order.items[0]?.image || "/products/product-placeholder.png"} alt="" className="h-12 w-12 shrink-0 !rounded-control bg-muted" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{order.items[0]?.title || shortOrderId(order.id)}</span>
                            <span className="block truncate text-sm text-muted-foreground">{order.customerName || "Customer"} · {formatPrice(order.totalAmount)}</span>
                          </span>
                          <AppStatusPill status={order.orderStatus} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing to send right now.</p>
                )}
              </AppCard>

              <AppCard className="p-5">
                <SectionTitle title={nextStep ? "Get ready to sell live" : "Ready to sell live"} description={`${steps.filter((step) => step.done).length} of ${steps.length} done`} />
                <Checklist items={steps} />
              </AppCard>

              <AppCard className="p-5">
                <SectionTitle title="Upcoming live slots" action={<Link href="/vendor/live-slots" className="inline-flex min-h-8 items-center text-sm font-semibold text-primary hover:underline">Manage</Link>} />
                {upcomingSlots.length ? (
                  <ul className="divide-y divide-border">
                    {upcomingSlots.map((slot) => (
                      <li key={slot.id} className="flex items-center justify-between gap-3 py-3">
                        <span className="min-w-0"><span className="block truncate text-sm font-semibold">{slot.title || slot.stallName || "Live slot"}</span><span className="block text-sm text-muted-foreground">{formatDate(slot.startTime, true)}</span></span>
                        <AppStatusPill status={slot.status} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No live slots booked.</p>
                )}
                <p className="mt-3 border-t border-border pt-3 text-sm text-muted-foreground">Plan: <span className="font-semibold text-foreground">{subscriptionState?.currentSubscription?.plan?.name ?? "None"}</span></p>
              </AppCard>

              <AppCard data-tour-id="vendor-add-product" className="p-5">
                <SectionTitle title="Running low" action={<Link href="/vendor/products" className="inline-flex min-h-8 items-center text-sm font-semibold text-primary hover:underline">All products</Link>} />
                {lowStock.length ? (
                  <ul className="divide-y divide-border">
                    {lowStock.map((product) => (
                      <li key={product.id} className="flex items-center gap-3 py-3">
                        <AppImage src={product.images[0] || "/products/product-placeholder.png"} alt="" className="h-12 w-12 shrink-0 !rounded-control bg-muted" />
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{product.title}</span><span className="block text-sm text-muted-foreground">{formatPrice(product.price)}</span></span>
                        <span className={cn("text-sm font-semibold", product.stock ? "text-warning" : "text-destructive")}>{product.stock ? `${product.stock} left` : "Sold out"}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{productCount ? "All your products are well stocked." : "You haven't added any products yet."}</p>
                )}
              </AppCard>
            </div>
          </div>
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

function Checklist({ items }: { items: Array<{ label: string; done: boolean; href: string }> }) {
  return (
    <ul className="grid gap-1">
      {items.map((item) => (
        <li key={item.label} className="flex min-h-11 items-center gap-3 text-sm">
          {item.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-success" aria-hidden /> : <Circle className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />}
          <span className={cn("flex-1", item.done ? "text-muted-foreground" : "font-semibold text-foreground")}>{item.label}<span className="sr-only">{item.done ? ", done" : ", not done"}</span></span>
          {item.done ? null : <Link href={item.href} className="inline-flex min-h-11 items-center px-1 font-semibold text-primary hover:underline" aria-label={`${item.label}: start`}>Start</Link>}
        </li>
      ))}
    </ul>
  );
}

export function VendorExhibitionsPageContent() {
  const currentVendor = useExpoStore((state) => state.currentVendor);
  const [exhibitions, setExhibitions] = useState<Exhibition[]>([]);
  const [requests, setRequests] = useState<VendorExhibitionRequest[]>([]);
  const [messageByExhibition, setMessageByExhibition] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadVendorExhibitions = async () => {
    setIsLoading(true);
    try {
      const [exhibitionResponse, requestResponse] = await Promise.all([getVendorExhibitions(), getVendorExhibitionRequests()]);
      setExhibitions(exhibitionResponse);
      setRequests(requestResponse);
      setError("");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load exhibitions.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadVendorExhibitions();
  }, []);

  const requestByExhibition = new Map<string, VendorExhibitionRequest>();
  for (const request of requests) {
    if (!requestByExhibition.has(request.exhibition_id)) {
      requestByExhibition.set(request.exhibition_id, request);
    }
  }
  const listed = exhibitions.filter((item) => item.status !== "draft" && item.status !== "cancelled" && (item.status !== "ended" || requestByExhibition.has(item.id)));
  const vendorIsApproved = currentVendor?.status === "approved";
  const leaveExhibition = async (exhibitionId: string, title: string) => {
    const confirmed = window.confirm(`Leave "${title}"? You will give up your stall there.`);
    if (!confirmed) return;
    setIsSubmitting(`leave:${exhibitionId}`);
    try {
      await leaveVendorExhibition(exhibitionId);
      await loadVendorExhibitions();
      setError("");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not leave exhibition.");
    } finally {
      setIsSubmitting("");
    }
  };

  const submitRequest = async (exhibitionId: string) => {
    setIsSubmitting(exhibitionId);
    try {
      await requestJoinExhibition(exhibitionId, messageByExhibition[exhibitionId] ?? "");
      await loadVendorExhibitions();
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not send your request.");
    } finally {
      setIsSubmitting("");
    }
  };

  return (
    <RoleShell role="vendor">
      <WorkspacePage title="Exhibitions" description="Ask to join an exhibition. Once you're accepted, we give you a stall in it.">
        <ActionMessage error={error} />
        {!vendorIsApproved ? <Notice tone="warning" className="mb-4">You can ask to join once your vendor account is approved.</Notice> : null}
        {isLoading && !exhibitions.length ? (
          <AppLoadingState rows={3} />
        ) : listed.length ? (
          <ul className="grid gap-4">
            {listed.map((exhibition) => {
              const request = requestByExhibition.get(exhibition.id);
              const isEnded = exhibition.status === "ended";
              const canRequest = !isEnded && vendorIsApproved && (!request || request.status === "denied" || request.status === "withdrawn");
              const canLeave = !isEnded && (request?.status === "pending" || request?.status === "accepted");
              return (
                <li key={exhibition.id} className="app-card overflow-hidden md:grid md:grid-cols-[220px_minmax(0,1fr)]">
                  <AppImage src={exhibition.bannerImage || "/stalls/stall-placeholder.png"} alt="" fallbackSrc="/stalls/stall-placeholder.png" className="h-36 w-full !rounded-none bg-muted md:h-full" />
                  <div className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="text-lg font-bold">{exhibition.title}</h2>
                        <p className="text-sm text-muted-foreground">{formatEventDates(exhibition.startDate, exhibition.endDate)} · {exhibition.stallCount ?? 0} stalls</p>
                      </div>
                      {exhibition.status === "live" ? <LiveBadge /> : <AppStatusPill status={exhibition.status === "scheduled" ? "upcoming" : exhibition.status} />}
                    </div>
                    {exhibition.description ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{exhibition.description}</p> : null}
                    {request && request.status !== "withdrawn" ? (
                      <p className="mt-3 text-sm font-medium">
                        {isEnded ? "You took part in this one." : request.status === "pending" ? "You've asked to join. We'll let you know here." : request.status === "accepted" ? "You're in." : "Your last request wasn't accepted."}
                        {request.admin_note && !isEnded ? <span className="block font-normal text-muted-foreground">Note from the team: {request.admin_note}</span> : null}
                      </p>
                    ) : null}
                    {canRequest ? (
                      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                        <input value={messageByExhibition[exhibition.id] ?? ""} onChange={(event) => setMessageByExhibition((state) => ({ ...state, [exhibition.id]: event.target.value }))} aria-label={`Note for ${exhibition.title}`} placeholder="Add a note (optional)" className={cn(fieldClass, "sm:max-w-sm")} />
                        <button type="button" disabled={Boolean(isSubmitting)} onClick={() => void submitRequest(exhibition.id)} className={buttonStyles("primary")}>{isSubmitting === exhibition.id ? "Sending…" : request ? "Ask again" : "Ask to join"}</button>
                      </div>
                    ) : null}
                    {canLeave ? (
                      <div className="mt-4 flex flex-wrap gap-2">
                        {request?.status === "accepted" ? <Link href="/vendor/stall" className={buttonStyles("secondary")}>Go to your stall</Link> : null}
                        <button type="button" disabled={Boolean(isSubmitting)} onClick={() => void leaveExhibition(exhibition.id, exhibition.title)} className={buttonStyles("ghost")}>{isSubmitting === `leave:${exhibition.id}` ? "Leaving…" : request?.status === "accepted" ? "Leave exhibition" : "Cancel request"}</button>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : error ? null : (
          <AppEmptyState icon={CalendarDays} title="No exhibitions to join yet" description="New exhibitions show up here as soon as they're announced." />
        )}
      </WorkspacePage>
    </RoleShell>
  );
}

export function VendorProductsPageContent() {
  const [products, setProducts] = useState<Product[]>([]);
  const [vendorStall, setVendorStall] = useState<Stall | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [compareAtPrice, setCompareAtPrice] = useState("");
  const [stock, setStock] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [productError, setProductError] = useState("");
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const loadProducts = async () => {
    setIsLoading(true);
    try {
      const [productResponse, stallResponse] = await Promise.all([
        getVendorProducts(),
        // No stall yet is a normal state, not a failure.
        getVendorStall().catch((error) => {
          if (isApiNotFoundError(error)) return null;
          throw error;
        })
      ]);
      setProducts(productResponse);
      setVendorStall(stallResponse);
      setProductError("");
    } catch (error) {
      setProductError(error instanceof Error ? error.message : "Could not load your products.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");
    setProductError("");
    setIsSaving(true);
    try {
      const parsedPrice = Number(price);
      const parsedCompareAtPrice = compareAtPrice ? Number(compareAtPrice) : parsedPrice;
      const parsedStock = Number(stock);
      if (!title.trim() || !description.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0 || !Number.isFinite(parsedStock) || parsedStock < 0) {
        setProductError("Fill in the name, description, price and stock.");
        return;
      }
      if (!Number.isFinite(parsedCompareAtPrice) || parsedCompareAtPrice < parsedPrice) {
        setProductError("The original price must be higher than the selling price, or left empty.");
        return;
      }
      if (!vendorStall?.id) {
        setProductError("You need a stall before you can add products.");
        return;
      }
      if (!imageUrl.trim()) {
        setProductError("Add a photo of the product first.");
        return;
      }
      await createVendorProduct({
        title: title.trim(),
        description: description.trim(),
        price: parsedPrice,
        compareAtPrice: parsedCompareAtPrice,
        stock: parsedStock,
        images: imageUrl.trim() ? [imageUrl.trim()] : [],
        stallId: vendorStall?.id ?? "",
        status: "active"
      });
      setTitle("");
      setDescription("");
      setPrice("");
      setCompareAtPrice("");
      setStock("");
      setImageUrl("");
      setMessage("Product added.");
      await loadProducts();
    } catch (error) {
      setProductError(error instanceof Error ? error.message : "Could not add the product.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <RoleShell role="vendor">
      <WorkspacePage title="Products" description={vendorStall ? `Sold from ${vendorStall.name}` : undefined} action={<a href="#add-product" className={buttonStyles("primary", "xl:hidden")}>Add a product</a>}>
        <ActionMessage error={productError} message={message} />
        {!isLoading && !vendorStall && !productError ? <Notice tone="warning" className="mb-4">You need a stall before you can add products. <Link href="/vendor/exhibitions" className="font-semibold underline">Join an exhibition</Link></Notice> : null}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-label="Your products" className="app-card p-4 sm:p-5">
            {isLoading && !products.length ? (
              <AppLoadingState rows={4} />
            ) : products.length ? (
              <ul className="divide-y divide-border">{products.map((product) => <ProductRow key={product.id} product={product} onChanged={loadProducts} onError={setProductError} />)}</ul>
            ) : productError ? <p className="text-sm text-muted-foreground">Your products will show here once they load.</p> : (
              <AppEmptyState compact className="!border-0" icon={Boxes} title="No products yet" description="Add at least 2 products so you can go live." />
            )}
          </section>
          <form id="add-product" data-tour-id="vendor-add-product" onSubmit={submit} className="app-card scroll-mt-20 p-5 xl:sticky xl:top-6">
            <h2 className="mb-4 text-lg font-bold">Add a product</h2>
            <fieldset disabled={!vendorStall?.id} className="grid gap-4">
              <Field label="Name"><input value={title} onChange={(event) => setTitle(event.target.value)} required className={fieldClass} /></Field>
              <Field label="Description"><textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Fabric, size, colour, care" required className={cn(fieldClass, "min-h-24")} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Price (₹)"><input value={price} onChange={(event) => setPrice(event.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" required className={fieldClass} /></Field>
                <Field label="Stock"><input value={stock} onChange={(event) => setStock(event.target.value.replace(/\D/g, ""))} inputMode="numeric" required className={fieldClass} /></Field>
              </div>
              <Field label="Original price (₹)" hint="Optional. Shown crossed out, with the discount."><input value={compareAtPrice} onChange={(event) => setCompareAtPrice(event.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className={fieldClass} /></Field>
              <ImageCropUpload uploadType="product_image" preset="product" value={imageUrl} label="Photo" onUploaded={setImageUrl} />
              <button disabled={!vendorStall?.id || isSaving} className={buttonStyles("primary", "w-full")}>{isSaving ? "Adding…" : "Add product"}</button>
            </fieldset>
          </form>
        </div>
      </WorkspacePage>
    </RoleShell>
  );
}

function ProductRow({ product, onChanged, onError }: { product: Product; onChanged: () => Promise<void>; onError: (message: string) => void }) {
  const [isBusy, setIsBusy] = useState(false);
  const isActive = product.status === "active";
  const run = async (action: () => Promise<unknown>) => {
    setIsBusy(true);
    try {
      await action();
      await onChanged();
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not update the product.");
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0">
      <AppImage src={product.images[0] ?? "/products/product-placeholder.png"} alt="" className="h-16 w-16 shrink-0 !rounded-control bg-muted" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold leading-5">{product.title}</p>
        <p className="mt-1 text-sm">
          <span className="font-semibold">{formatPrice(product.price)}</span>
          {product.compareAtPrice > product.price ? <span className="ml-2 text-muted-foreground line-through">{formatPrice(product.compareAtPrice)}</span> : null}
          <span className={cn("ml-2", product.stock > 5 ? "text-muted-foreground" : product.stock ? "font-semibold text-warning" : "font-semibold text-destructive")}>{product.stock ? `${product.stock} in stock` : "Sold out"}</span>
        </p>
      </div>
      <div className="flex items-center gap-1 max-sm:w-full">
        <AppStatusPill status={isActive ? "on sale" : "hidden"} className="max-sm:mr-auto" />
        <button type="button" disabled={isBusy} onClick={() => void run(() => patchVendorProduct(product.id, { status: isActive ? "inactive" : "active" }))} className={buttonStyles("ghost", "!px-3")} aria-label={`${isActive ? "Hide" : "Show"} ${product.title}`}>{isActive ? "Hide" : "Show"}</button>
        <button type="button" disabled={isBusy} onClick={() => { if (window.confirm(`Delete "${product.title}"?`)) void run(() => deleteVendorProductApi(product.id)); }} className={buttonStyles("ghost", "!px-3 !text-destructive")} aria-label={`Delete ${product.title}`}>Delete</button>
      </div>
    </li>
  );
}

export function VendorLivePageContent() {
  const liveSession = useExpoStore((state) => state.liveSession);
  const chatMessages = useExpoStore((state) => state.chatMessages);
  const currentUser = useExpoStore((state) => state.currentUser);
  const currentVendor = useExpoStore((state) => state.currentVendor);
  const startLiveState = useExpoStore((state) => state.startLive);
  const endLive = useExpoStore((state) => state.endLive);
  const pinProduct = useExpoStore((state) => state.pinProduct);
  const syncLiveSession = useExpoStore((state) => state.syncLiveSession);
  const setChatMessages = useExpoStore((state) => state.setChatMessages);
  const mergeChatMessages = useExpoStore((state) => state.mergeChatMessages);
  const [message, setMessage] = useState("");
  const [streamMode, setStreamMode] = useState<"camera" | "rtmp">("camera");
  const [livekitConnection, setLivekitConnection] = useState<LiveKitConnection | null>(null);
  const [streamNote, setStreamNote] = useState("");
  const [chatError, setChatError] = useState("");
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [liveSessionId, setLiveSessionId] = useState("");
  const [liveStartedAt, setLiveStartedAt] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [pinnedProduct, setPinnedProduct] = useState<Product | null>(null);
  const [bargainState, setBargainState] = useState<BargainState | null>(null);
  const [bargainError, setBargainError] = useState("");
  const [bargainForm, setBargainForm] = useState({
    basePrice: "",
    sellingPrice: "",
    offerStep: "10",
    quantityLimit: "10",
    durationMinutes: "10"
  });
  const [productError, setProductError] = useState("");
  const [orderError, setOrderError] = useState("");
  const [vendorStall, setVendorStall] = useState<Stall | null>(null);
  const [liveAccess, setLiveAccess] = useState<LiveAccessStatus | null>(null);
  const [isLiveLoading, setIsLiveLoading] = useState(true);
  const activeProductCount = products.filter((product) => product.status === "active").length;
  const pinned = pinnedProduct ?? products.find((product) => product.id === liveSession.pinnedProductId) ?? null;
  const vendorSender = currentUser?.role === "vendor" ? currentUser : null;
  const hasStallBanner = hasUploadedBrandAsset(vendorStall?.bannerImage);
  const hasVendorLogo = hasUploadedBrandAsset(vendorStall?.vendorLogo);
  const liveReadiness = [
    { label: "Vendor account approved", done: currentVendor?.status === "approved", href: "/vendor" },
    { label: "Get a stall in an exhibition", done: Boolean(vendorStall), href: "/vendor/exhibitions" },
    { label: "Add a stall banner", done: hasStallBanner, href: "/vendor/stall" },
    { label: "Add your logo", done: hasVendorLogo, href: "/vendor/stall" },
    { label: "Add at least 2 products", done: activeProductCount >= 2, href: "/vendor/products" }
  ];
  const isReadyToSell = liveReadiness.every((item) => item.done);
  const isLiveActive = Boolean(vendorStall) && (
    liveSession.status === "live"
    || vendorStall?.status === "live"
    || vendorStall?.liveStatus === "live"
  );
  const canAccessLiveConsole = isLiveActive || isReadyToSell;

  useEffect(() => {
    let active = true;
    setChatMessages([]);
    const syncChat = async () => {
      try {
        const [stallResponse, productResponse] = await Promise.all([getVendorStall(), getVendorProducts()]);
        if (!active) {
          return;
        }
        setVendorStall(stallResponse);
        setProducts(productResponse);
        setProductError("");
        getVendorLiveAccess(stallResponse.id).then((response) => {
          if (active) setLiveAccess(response);
        }).catch(() => {
          if (active) setLiveAccess(null);
        });
        try {
          const response = await getLiveSessionState(stallResponse.id);
          if (!active) {
            return;
          }
          setPinnedProduct(response.pinned_product ?? null);
          const sessionId = response.live_session.id ?? response.live_session.liveSessionId;
          if (sessionId) {
            setLiveSessionId(sessionId);
            const messages = await getLiveMessages(sessionId);
            const bargain = await getBargainState(sessionId).catch(() => null);
            if (active) {
              setChatMessages(messages);
              if (bargain) setBargainState(bargain);
              setChatError("");
            }
          } else if (response.messages) {
            setChatMessages(response.messages);
          }
          const session = response.live_session;
          setLiveStartedAt(session.started_at ?? session.startedAt ?? null);
          syncLiveSession({
            status: session.status,
            pinnedProductId: session.pinnedProductId ?? session.pinned_product_id ?? response.pinned_product?.id,
            viewerCount: session.viewerCount ?? session.viewer_count
          });
        } catch {
          if (active) {
            endLive();
            setLivekitConnection(null);
            setLiveSessionId("");
            setLiveStartedAt(null);
            setPinnedProduct(null);
            setVendorStall((previous) =>
              previous ? { ...previous, status: "assigned", liveStatus: "offline", viewerCount: 0, liveStartedAt: null } : previous
            );
            syncLiveSession({ status: "ended", viewerCount: 0 });
            setChatError("");
          }
        }
      } catch {
        if (active) {
          setVendorStall(null);
          setLiveAccess(null);
          setLivekitConnection(null);
          setLiveSessionId("");
          setLiveStartedAt(null);
          setPinnedProduct(null);
          endLive();
          syncLiveSession({ status: "ended", viewerCount: 0 });
          setChatError("Reconnecting…");
          setProductError("We couldn't load your stall and products. Trying again.");
        }
      } finally {
        if (active) {
          setIsLiveLoading(false);
        }
      }
    };
    syncChat();
    const intervalId = window.setInterval(syncChat, 2000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [endLive, setChatMessages, syncLiveSession]);

  useEffect(() => {
    let active = true;
    const loadOrders = async () => {
      try {
        const response = await getVendorOrders();
        if (active) {
          setOrders(response);
          setOrderError("");
        }
      } catch (error) {
        if (active) {
          setOrderError(error instanceof Error ? error.message : "Could not load orders.");
        }
      }
    };
    void loadOrders();
    const intervalId = window.setInterval(loadOrders, 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = message.trim();
    if (!text) {
      return;
    }
    const sessionId = liveSessionId || liveSession.id;
    if (!vendorSender) {
      setChatError("Log in as a vendor to reply.");
      return;
    }
    if (!sessionId) {
      setChatError("Live chat is connecting. Try again in a moment.");
      return;
    }
    setIsSendingMessage(true);
    try {
      const savedMessage = await postLiveMessage(sessionId, {
        sender_id: vendorSender.id,
        sender_name: vendorSender.name,
        sender_role: "vendor",
        message: text
      });
      mergeChatMessages([savedMessage]);
      const messages = await getLiveMessages(sessionId);
      setChatMessages(messages);
      setChatError("");
      setMessage("");
    } catch {
      setChatError("Message failed to send. Try again.");
    } finally {
      setIsSendingMessage(false);
    }
  };

  const startVendorStream = async () => {
    try {
      setStreamNote("Starting…");
      if (!vendorStall || !currentVendor) {
        setStreamNote("You need a stall before you can go live.");
        return;
      }
      if (!hasUploadedBrandAsset(vendorStall.bannerImage) || !hasUploadedBrandAsset(vendorStall.vendorLogo)) {
        setStreamNote("Add a stall banner and logo before going live.");
        return;
      }
      if (activeProductCount < 2) {
        setStreamNote("Add at least 2 products before going live.");
        return;
      }
      const response = await startVendorLive({
        exhibition_id: vendorStall.exhibitionId,
        stall_id: vendorStall.id,
        vendor_id: currentVendor.id,
        stream_mode: streamMode
      });
      if (response.live_access) {
        setLiveAccess(response.live_access);
      }
      const session = response.live_session;
      const sessionId = session.id ?? session.liveSessionId;
      if (sessionId) setLiveSessionId(sessionId);
      setLiveStartedAt(session.started_at ?? session.startedAt ?? null);
      syncLiveSession({
        status: session.status,
        pinnedProductId: session.pinnedProductId ?? session.pinned_product_id,
        viewerCount: session.viewerCount ?? session.viewer_count
      });
      startLiveState();
      setLivekitConnection(response.livekit);
      if (streamMode === "rtmp") {
        setStreamNote(`Server: ${session.rtmp_url ?? "not ready yet"}\nStream key: ${session.stream_key ?? "not ready yet"}`);
      } else if (response.livekit.mode === "real") {
        setStreamNote("");
      } else if (response.livekit.mode === "fallback") {
        setStreamNote("You're live without video. Shoppers can still chat and buy.");
      } else {
        setStreamNote("The camera didn't start. Check your connection and try again.");
      }
    } catch (error) {
      setLivekitConnection(null);
      setStreamNote(error instanceof Error ? error.message : "The camera didn't start. Check your connection and try again.");
    }
  };

  const openBargainForPinned = async () => {
    const sessionId = liveSessionId || liveSession.id;
    if (!sessionId || !pinned) {
      setBargainError("Go live and show a product first.");
      return;
    }
    try {
      const state = await startBargain({
        liveSessionId: sessionId,
        productId: pinned.id,
        basePrice: Number(bargainForm.basePrice || Math.max(1, Math.floor(pinned.price * 0.75))),
        sellingPrice: Number(bargainForm.sellingPrice || pinned.price),
        minVisibleOffer: Number(bargainForm.basePrice || Math.max(1, Math.floor(pinned.price * 0.75))),
        offerStep: Number(bargainForm.offerStep || 10),
        quantityLimit: Number(bargainForm.quantityLimit || 10),
        durationMinutes: Number(bargainForm.durationMinutes || 10)
      });
      setBargainState(state);
      setBargainError("");
    } catch (error) {
      setBargainError(error instanceof Error ? error.message : "Could not open offers.");
    }
  };

  const acceptGroup = async (price: number) => {
    if (!bargainState?.session) return;
    try {
      const state = await acceptBargainGroup(bargainState.session.id, price);
      setBargainState(state);
      setBargainError("");
    } catch (error) {
      setBargainError(error instanceof Error ? error.message : "Could not accept that offer.");
    }
  };

  const sendCounter = async (price: number) => {
    if (!bargainState?.session) return;
    try {
      const state = await counterBargain(bargainState.session.id, price);
      setBargainState(state);
      setBargainError("");
    } catch (error) {
      setBargainError(error instanceof Error ? error.message : "Could not send your price.");
    }
  };

  const closeCurrentBargain = async () => {
    if (!bargainState?.session) return;
    try {
      const state = await closeBargain(bargainState.session.id);
      setBargainState(state);
      setBargainError("");
    } catch (error) {
      setBargainError(error instanceof Error ? error.message : "Could not close offers.");
    }
  };

  const stopVendorStream = async () => {
    try {
      const session = await endVendorLive();
      syncLiveSession({
        status: session.status,
        pinnedProductId: session.pinnedProductId ?? session.pinned_product_id,
        viewerCount: session.viewerCount ?? session.viewer_count
      });
    } catch {
      // Local state still reflects the vendor ending their session.
    }
    setLivekitConnection(null);
    endLive();
    setLiveStartedAt(null);
    setStreamNote("Your live has ended.");
  };

  const showProduct = async (productId: string) => {
    try {
      const sessionId = liveSessionId || liveSession.id;
      const session = await pinLiveProduct(sessionId, productId);
      syncLiveSession({
        status: session.status,
        pinnedProductId: session.pinnedProductId ?? session.pinned_product_id,
        viewerCount: session.viewerCount ?? session.viewer_count
      });
      setPinnedProduct(session.pinned_product ?? products.find((product) => product.id === productId) ?? null);
      pinProduct(productId);
    } catch {
      setProductError("Go live first, then choose the product to show.");
    }
  };

  if (!isLiveLoading && !canAccessLiveConsole) {
    return (
      <RoleShell role="vendor">
        <WorkspacePage title="Go live" description="Finish these steps and you can start selling live.">
          <ActionMessage error={productError} />
          {productError && !vendorStall ? null : <AppCard className="max-w-2xl p-5 sm:p-6"><Checklist items={liveReadiness} /></AppCard>}
        </WorkspacePage>
      </RoleShell>
    );
  }

  return (
    <RoleShell role="vendor">
      <WorkspacePage
        title="Go live"
        description={vendorStall ? vendorStall.name : undefined}
        action={isLiveActive ? <><LiveBadge label={`LIVE · ${liveSession.viewerCount ?? 0} watching`} className="self-center" /><LiveElapsedCounter startedAt={liveStartedAt} /></> : null}
      >
        <ActionMessage error={productError} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="grid min-w-0 gap-5">
            <AppCard data-tour-id="vendor-camera-preview" className="p-3 sm:p-5">
              {isLiveLoading ? (
                <div className="app-skeleton aspect-video w-full rounded-card" role="status" aria-label="Loading" />
              ) : livekitConnection?.mode === "real" ? (
                <LiveKitStage connection={livekitConnection} publish className="aspect-video max-h-[60vh] w-full" />
              ) : (
                <div className="grid aspect-video max-h-[60vh] w-full place-items-center rounded-card bg-muted p-5 text-center">
                  <div className="max-w-md">
                    <Radio className="mx-auto h-8 w-8 text-muted-foreground" strokeWidth={1.6} aria-hidden />
                    <p className="mt-3 text-lg font-bold">{isLiveActive ? "You're live" : "You're not live yet"}</p>
                    <p role="status" className="mt-1 whitespace-pre-line break-words text-sm leading-6 text-muted-foreground">{streamNote || (isLiveActive ? "Press Reconnect to turn your camera back on." : streamMode === "camera" ? "Your browser will ask to use your camera and microphone." : "You'll get a server address and stream key for your streaming app.")}</p>
                  </div>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" data-tour-id="vendor-go-live" onClick={startVendorStream} disabled={!isReadyToSell || !vendorStall || !currentVendor || livekitConnection?.mode === "real"} className={buttonStyles("primary", "min-h-12 !px-7 max-sm:flex-1")}>{isLiveActive ? "Reconnect" : "Go live"}</button>
                {isLiveActive ? <button type="button" onClick={() => { if (window.confirm("End your live now? Shoppers will be disconnected.")) void stopVendorStream(); }} className={buttonStyles("danger", "min-h-12 max-sm:flex-1")}>End live</button> : null}
                {isLiveActive ? null : (
                  <div role="group" aria-label="Video source" className="grid grid-cols-2 gap-1 rounded-control border border-border bg-muted p-1 max-sm:w-full sm:ml-auto">
                    {([["camera", "This device"], ["rtmp", "Streaming app"]] as const).map(([mode, label]) => (
                      <button key={mode} type="button" aria-pressed={streamMode === mode} onClick={() => setStreamMode(mode)} className={cn("min-h-11 rounded-[9px] px-4 text-sm font-semibold", streamMode === mode ? "bg-card text-foreground shadow-soft" : "text-muted-foreground hover:text-foreground")}>{label}</button>
                    ))}
                  </div>
                )}
              </div>
              {liveAccess && !liveAccess.canGoLive && !isLiveActive ? <Notice tone="warning" className="mt-4">{liveAccess.message} <Link href="/vendor/live-slots" className="font-semibold underline">See live slots</Link></Notice> : null}
            </AppCard>

            <AppCard data-tour-id="vendor-pin-product" className="p-4 sm:p-5">
              <SectionTitle title="Show a product" description="The one you pick appears on every shopper's screen." />
              {products.length ? (
                <ul className="divide-y divide-border">
                  {products.map((product) => {
                    const isPinned = product.id === pinned?.id;
                    return (
                      <li key={product.id} className="flex items-center gap-3 py-3">
                        <AppImage src={product.images[0] ?? "/products/product-placeholder.png"} alt="" className="h-14 w-14 shrink-0 !rounded-control bg-muted" />
                        <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm font-semibold leading-5">{product.title}</span><span className="text-sm text-muted-foreground">{formatPrice(product.price)} · {product.stock} left</span></span>
                        {isPinned ? <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-success"><CheckCircle2 className="h-4 w-4" aria-hidden />Showing</span> : <button type="button" disabled={!isLiveActive} onClick={() => void showProduct(product.id)} className={buttonStyles("secondary", "!px-4")} aria-label={`Show ${product.title}`}>Show</button>}
                      </li>
                    );
                  })}
                </ul>
              ) : isLiveLoading ? <AppLoadingState rows={2} /> : <p className="text-sm text-muted-foreground">You have no products yet.</p>}
            </AppCard>
          </div>

          <div className="grid min-w-0 gap-5">
            <AppCard className="flex h-[440px] flex-col p-4 sm:p-5" data-tour-id="vendor-live-chat">
              <h2 className="mb-3 text-lg font-bold">Chat</h2>
              <LiveChatPanel className="flex-1" messages={chatMessages.slice(-50)} message={message} setMessage={setMessage} onSubmit={submit} errorText={chatError} isSending={isSendingMessage} disabledText={isLiveActive ? "" : "Chat opens when you go live."} />
            </AppCard>
            <VendorBargainPanel
              pinned={isLiveActive ? pinned : null}
              bargainState={bargainState}
              bargainForm={bargainForm}
              setBargainForm={setBargainForm}
              onOpen={openBargainForPinned}
              onAcceptGroup={acceptGroup}
              onCounter={sendCounter}
              onClose={closeCurrentBargain}
              error={bargainError}
            />
            <AppCard className="p-4 sm:p-5">
              <SectionTitle title="Latest orders" action={<Link href="/vendor/orders" target="_blank" className="inline-flex min-h-8 items-center text-sm font-semibold text-primary hover:underline">Open in new tab</Link>} />
              {orderError ? <Notice tone="error">{orderError}</Notice> : null}
              {orders.length ? (
                <ul className="divide-y divide-border">
                  {orders.slice(0, 4).map((order) => (
                    <li key={order.id} className="flex items-center justify-between gap-3 py-2.5 text-sm"><span className="min-w-0 truncate font-semibold">{order.items[0]?.title ?? shortOrderId(order.id)}</span><span className="shrink-0">{formatPrice(order.totalAmount)}</span></li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No orders yet.</p>}
            </AppCard>
          </div>
        </div>
      </WorkspacePage>
    </RoleShell>
  );
}

function VendorBargainPanel({
  pinned,
  bargainState,
  bargainForm,
  setBargainForm,
  onOpen,
  onAcceptGroup,
  onCounter,
  onClose,
  error
}: {
  pinned: Product | null;
  bargainState: BargainState | null;
  bargainForm: { basePrice: string; sellingPrice: string; offerStep: string; quantityLimit: string; durationMinutes: string };
  setBargainForm: (value: { basePrice: string; sellingPrice: string; offerStep: string; quantityLimit: string; durationMinutes: string }) => void;
  onOpen: () => void;
  onAcceptGroup: (price: number) => void;
  onCounter: (price: number) => void;
  onClose: () => void;
  error: string;
}) {
  const session = bargainState?.session;
  const topGroup = bargainState?.offerGroups[0];
  const counterDefault = topGroup?.offerPrice ?? session?.minVisibleOffer ?? pinned?.price ?? 0;
  const [counterDraft, setCounterDraft] = useState("");
  const [counterTarget, setCounterTarget] = useState<{ offerPrice: number; customers: number } | null>(null);
  const counterValue = Number(counterDraft || 0);
  const canSendCounter = Boolean(session) && counterValue >= Number(session?.minVisibleOffer ?? 0) && counterValue <= Number(session?.sellingPrice ?? 0);
  const openCounterWindow = (group: { offerPrice: number; customers: number }) => {
    const suggested = Math.max(counterDefault, group.offerPrice);
    setCounterTarget(group);
    setCounterDraft(String(suggested));
  };
  const submitCounterWindow = () => {
    if (!canSendCounter) return;
    onCounter(counterValue);
    setCounterTarget(null);
  };

  return (
    <AppCard className="p-4 sm:p-5">
      <SectionTitle title="Offers" description={session ? (session.acceptedPrice || session.sellingPrice ? `Open on this product at ${formatPrice(session.acceptedPrice || session.sellingPrice)}` : "Shoppers can offer a price now.") : "Let shoppers offer a price for the product you're showing."} action={session ? <AppStatusPill status="active" /> : null} />
      {error ? <Notice tone="error" className="mb-4">{error}</Notice> : null}

      {session ? (
        <div className="grid gap-3">
          {session.acceptedPrice ? <Notice tone="success">You accepted {formatPrice(session.acceptedPrice)}.</Notice> : null}
          {session.counterPrice ? <p className="text-sm">You offered <b>{formatPrice(session.counterPrice)}</b></p> : null}
          {bargainState?.offerGroups.length ? (
            <ul className="divide-y divide-border">
              {bargainState.offerGroups.slice(0, 4).map((group) => (
                <li key={group.offerPrice} className="flex flex-wrap items-center gap-2 py-2.5">
                  <span className="min-w-0 flex-1 text-sm"><b>{formatPrice(group.offerPrice)}</b><span className="block text-muted-foreground">{group.customers} {group.customers === 1 ? "shopper" : "shoppers"}</span></span>
                  <button type="button" onClick={() => openCounterWindow(group)} className={buttonStyles("secondary", "!px-3")}>Change price</button>
                  <button type="button" onClick={() => onAcceptGroup(group.offerPrice)} className={buttonStyles("primary", "!px-3")}>Accept</button>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted-foreground">No offers yet.</p>}
          {counterTarget ? (
            <div className="rounded-control border border-border bg-muted p-4">
              <Field label="Your price (₹)" hint={`Between ${formatPrice(session.minVisibleOffer)} and ${formatPrice(session.sellingPrice)}`}>
                <input value={counterDraft} onChange={(event) => setCounterDraft(event.target.value.replace(/\D/g, ""))} inputMode="numeric" autoFocus className={fieldClass} />
              </Field>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={submitCounterWindow} disabled={!canSendCounter} className={buttonStyles("primary", "flex-1")}>Send price</button>
                <button type="button" onClick={() => setCounterTarget(null)} className={buttonStyles("ghost")}>Cancel</button>
              </div>
            </div>
          ) : null}
          <button type="button" onClick={onClose} className={buttonStyles("secondary")}>Stop taking offers</button>
        </div>
      ) : pinned ? (
        <div className="grid gap-3">
          <p className="text-sm"><span className="font-semibold">{pinned.title}</span> · {formatPrice(pinned.price)}</p>
          <div className="grid grid-cols-2 gap-3">
            {([["basePrice", "Lowest offer (₹)"], ["sellingPrice", "Start price (₹)"], ["quantityLimit", "Pieces"], ["durationMinutes", "Minutes"]] as const).map(([key, label]) => (
              <Field key={key} label={label}>
                <input value={bargainForm[key]} onChange={(event) => setBargainForm({ ...bargainForm, [key]: event.target.value.replace(/\D/g, "") })} placeholder={key === "basePrice" ? String(Math.max(1, Math.floor(pinned.price * 0.75))) : key === "sellingPrice" ? String(pinned.price) : ""} inputMode="numeric" className={fieldClass} />
              </Field>
            ))}
          </div>
          <button type="button" onClick={onOpen} className={buttonStyles("primary")}>Start taking offers</button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Go live and show a product to start.</p>
      )}
    </AppCard>
  );
}

export function VendorOrdersPageContent() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const currentVendor = useExpoStore((state) => state.currentVendor);
  useEffect(() => {
    let active = true;
    setIsLoading(true);
    getVendorOrders()
      .then((response) => {
        if (active) {
          setOrders(response);
          setError("");
        }
      })
      .catch((errorValue) => {
        if (active) setError(errorValue instanceof Error ? errorValue.message : "Could not load your orders.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const vendorItemsForOrder = (order: Order) => currentVendor?.id ? order.items.filter((item) => item.vendorId === currentVendor.id) : order.items;
  const vendorOrderTotal = (order: Order) => vendorItemsForOrder(order).reduce((sum, item) => sum + item.totalPrice, 0);
  const visibleOrders = orders
    .filter((order) => vendorItemsForOrder(order).length > 0)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const paidOrders = visibleOrders.filter((order) => order.paymentStatus === "paid");
  const openOrders = visibleOrders.filter((order) => !["delivered", "fulfilled", "cancelled"].includes(order.orderStatus));
  const revenue = paidOrders.reduce((sum, order) => sum + vendorOrderTotal(order), 0);

  return (
    <RoleShell role="vendor">
      <WorkspacePage title="Orders" description="Totals include only your products.">
        <ActionMessage error={error} />
        {error && !orders.length ? null : <StatRow
          loading={isLoading}
          items={[
            { label: "To send", value: openOrders.length },
            { label: "All orders", value: visibleOrders.length },
            { label: "Paid", value: paidOrders.length },
            { label: "Paid sales", value: formatPrice(revenue) }
          ]}
        />}
        <div className="mt-5 grid gap-4">
          {isLoading ? (
            <AppLoadingState rows={4} />
          ) : visibleOrders.length ? (
            visibleOrders.map((order) => (
              <VendorReceivedOrderCard
                key={order.id}
                order={order}
                items={vendorItemsForOrder(order)}
                vendorTotal={vendorOrderTotal(order)}
                onFulfilled={(updatedOrder) => setOrders((currentOrders) => currentOrders.map((item) => (item.id === updatedOrder.id ? updatedOrder : item)))}
              />
            ))
          ) : error ? null : (
            <AppEmptyState icon={ShoppingBag} title="No orders yet" description="When someone buys from you, the order shows up here." />
          )}
        </div>
      </WorkspacePage>
    </RoleShell>
  );
}

function VendorReceivedOrderCard({
  order,
  items,
  vendorTotal,
  onFulfilled
}: {
  order: Order;
  items: Order["items"];
  vendorTotal: number;
  onFulfilled: (order: Order) => void;
}) {
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? "");
  const [packagePhotoUrl, setPackagePhotoUrl] = useState(order.packagePhotoUrl ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [fulfillmentError, setFulfillmentError] = useState("");
  const [fulfillmentOpen, setFulfillmentOpen] = useState(false);
  const isClosed = closedOrderStatuses.includes(order.orderStatus);
  const isFulfilled = ["fulfilled", "delivered"].includes(order.orderStatus);

  const markFulfilled = async () => {
    setIsSaving(true);
    setFulfillmentError("");
    try {
      onFulfilled(await updateVendorOrderStatus(order.id, { orderStatus: "fulfilled", trackingNumber, packagePhotoUrl }));
      setFulfillmentOpen(false);
    } catch (requestError) {
      setFulfillmentError(requestError instanceof Error ? requestError.message : "Could not update the order.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <article className="app-card p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-bold">Order {shortOrderId(order.id)}</h2>
          <p className="text-sm text-muted-foreground">{formatDate(order.createdAt, true)}</p>
        </div>
        <div className="flex flex-wrap gap-2"><AppStatusPill status={order.paymentStatus === "pending" ? "unpaid" : order.paymentStatus} /><AppStatusPill status={order.orderStatus} /></div>
      </div>

      <div className="mt-4 grid gap-5 border-t border-border pt-4 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        <ul className="grid content-start gap-3">
          {items.map((item) => (
            <li key={item.id ?? item.productId} className="flex items-center gap-3 text-sm">
              <AppImage src={item.image} alt="" className="h-12 w-12 shrink-0 !rounded-control bg-muted" />
              <span className="min-w-0 flex-1"><span className="block font-semibold leading-5">{item.title}</span><span className="text-muted-foreground">{item.quantity} × {formatPrice(item.unitPrice)}</span></span>
              <span className="font-semibold">{formatPrice(item.totalPrice)}</span>
            </li>
          ))}
          {items.length > 1 ? <li className="flex justify-between border-t border-border pt-3 font-bold"><span>Total</span><span>{formatPrice(vendorTotal)}</span></li> : null}
        </ul>
        <div className="text-sm leading-6">
          <p className="font-semibold">{order.customerName ?? "Customer"}</p>
          {order.shippingAddress ? <p className="break-words text-muted-foreground">{order.shippingAddress}</p> : null}
          {order.customerPhone ? <p><a href={`tel:${order.customerPhone}`} className="inline-flex min-h-8 items-center text-primary hover:underline">{order.customerPhone}</a></p> : null}
          {order.customerEmail ? <p><a href={`mailto:${order.customerEmail}`} className="inline-flex min-h-8 items-center break-all text-primary hover:underline">{order.customerEmail}</a></p> : null}
          {order.trackingNumber ? <p className="mt-1">Tracking: <b className="break-all">{order.trackingNumber}</b></p> : null}
          {isFulfilled && order.packagePhotoUrl ? <p><a href={order.packagePhotoUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center text-primary hover:underline">See package photo</a></p> : null}
        </div>
      </div>

      {isClosed ? null : fulfillmentOpen ? (
        <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:max-w-md">
          <Field label="Tracking number"><input value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value)} className={fieldClass} /></Field>
          <ImageCropUpload uploadType="package_photo" preset="package" value={packagePhotoUrl} label="Photo of the package" onUploaded={setPackagePhotoUrl} />
          {fulfillmentError ? <Notice tone="error">{fulfillmentError}</Notice> : null}
          <div className="flex gap-2">
            <button type="button" disabled={isSaving || !trackingNumber.trim() || !packagePhotoUrl.trim()} onClick={() => void markFulfilled()} className={buttonStyles("primary", "flex-1")}>{isSaving ? "Saving…" : "Mark as sent"}</button>
            <button type="button" onClick={() => setFulfillmentOpen(false)} className={buttonStyles("ghost")}>Cancel</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setFulfillmentOpen(true)} className={buttonStyles("primary", "mt-4 max-sm:w-full")}>Send this order</button>
      )}
    </article>
  );
}
