"use client";

import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { ArrowLeft, Eye, Minus, Plus, Share2, ShoppingBag, Store, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { AppImage } from "@/components/ui/app-image";
import { AppEmptyState, LiveBadge, Notice } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { cn, formatPrice } from "@/lib/utils";
import { useExpoStore } from "@/lib/cart-store";
import { CartDrawer } from "@/components/cart/cart-drawer";
import {
  addCartItem,
  getBargainState,
  getLiveMessages,
  getLiveSessionState,
  getStall,
  getStallProducts,
  isApiNotFoundError,
  joinLiveSession,
  placeBargainOffer,
  postLiveMessage
} from "@/lib/api";
import { BargainState, LiveKitConnection, Product, Stall } from "@/lib/types";
import { UserLiveKitViewer } from "@/components/live/user-livekit-viewer";
import { LiveChatPanel } from "@/components/live/live-chat-panel";
import { useDeviceExperience } from "@/components/mobile/responsive-device-view";

type LiveViewStatus = "connecting" | "live" | "offline";
type RailTab = "chat" | "products" | "offers";

function productImage(product?: Product | null) {
  return product?.images?.[0] || "/products/product-placeholder.png";
}

function productInStock(product?: Product | null) {
  return Boolean(product && product.status === "active" && product.stock > 0);
}

function customerSafeLiveError(message: string, fallback: string) {
  if (!message) return fallback;
  if (/api server|backend_api_url|next_public_api_url|configured|failed to fetch|network/i.test(message.toLowerCase())) {
    return fallback;
  }
  return message;
}

function compactCount(value: number) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
  return String(value);
}

export function LiveRoom({ stallId }: { stallId: string }) {
  const router = useRouter();
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const [mobileSheet, setMobileSheet] = useState<RailTab | null>(null);
  const [desktopTab, setDesktopTab] = useState<RailTab>("chat");
  const [livekitConnection, setLivekitConnection] = useState<LiveKitConnection | null>(null);
  const [streamError, setStreamError] = useState("");
  const [chatError, setChatError] = useState("");
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [liveSessionId, setLiveSessionId] = useState("");
  const [stall, setStall] = useState<Stall | null>(null);
  const [productCatalog, setProductCatalog] = useState<Product[]>([]);
  const [pinnedProduct, setPinnedProduct] = useState<Product | null>(null);
  const [bargainState, setBargainState] = useState<BargainState | null>(null);
  const [offerDraft, setOfferDraft] = useState(0);
  const offerDraftSessionRef = useRef("");
  const offerDraftVendorPriceKeyRef = useRef("");
  const [bargainError, setBargainError] = useState("");
  const [dataError, setDataError] = useState("");
  const [shareStatus, setShareStatus] = useState("");
  const [isJoining, setIsJoining] = useState(true);
  const [isMissing, setIsMissing] = useState(false);
  const experience = useDeviceExperience();
  const closeSheet = useCallback(() => setMobileSheet(null), []);

  const cartCount = useExpoStore((state) => state.cart.reduce((sum, item) => sum + item.quantity, 0));
  const addLocalItem = useExpoStore((state) => state.addToCart);
  const openCart = useExpoStore((state) => state.openCart);
  const setCartItems = useExpoStore((state) => state.setCartItems);
  const liveSession = useExpoStore((state) => state.liveSession);
  const chatMessages = useExpoStore((state) => state.chatMessages);
  const currentUser = useExpoStore((state) => state.currentUser);
  const syncLiveSession = useExpoStore((state) => state.syncLiveSession);
  const setChatMessages = useExpoStore((state) => state.setChatMessages);
  const mergeChatMessages = useExpoStore((state) => state.mergeChatMessages);
  const pinProduct = useExpoStore((state) => state.pinProduct);

  const vendorName = stall?.vendorName ?? stall?.assignedVendorName ?? stall?.name ?? "Vendor";
  const featured = useMemo(
    () => pinnedProduct ?? productCatalog.find((item) => item.id === liveSession.pinnedProductId) ?? null,
    [liveSession.pinnedProductId, pinnedProduct, productCatalog]
  );
  const viewerCount = liveSession.viewerCount ?? stall?.viewerCount ?? 0;
  const canChat = currentUser?.role === "user";
  const liveStatus: LiveViewStatus = isJoining ? "connecting" : liveSession.status === "live" ? "live" : "offline";

  const syncOfferDraftFromBargainState = useCallback((state: BargainState | null) => {
    const session = state?.session;
    if (!session) {
      offerDraftSessionRef.current = "";
      offerDraftVendorPriceKeyRef.current = "";
      setOfferDraft(0);
      return;
    }

    const vendorPriceKey = `${session.id}:${session.sellingPrice}:${session.counterPrice ?? ""}`;
    if (offerDraftSessionRef.current !== session.id) {
      offerDraftSessionRef.current = session.id;
      offerDraftVendorPriceKeyRef.current = vendorPriceKey;
      setOfferDraft(session.counterPrice ?? session.sellingPrice ?? state.myOffer?.offerPrice ?? session.minVisibleOffer ?? 0);
      return;
    }

    if (offerDraftVendorPriceKeyRef.current !== vendorPriceKey) {
      offerDraftVendorPriceKeyRef.current = vendorPriceKey;
      setOfferDraft(session.counterPrice ?? session.sellingPrice ?? state.myOffer?.offerPrice ?? session.minVisibleOffer ?? 0);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadStallProducts = async () => {
      try {
        const [stallResponse, productsResponse] = await Promise.all([
          getStall(stallId),
          getStallProducts(stallId)
        ]);
        if (!active) return;
        setStall(stallResponse);
        setProductCatalog(productsResponse.filter((product) => product.status === "active"));
        setDataError("");
      } catch (error) {
        if (!active) return;
        if (isApiNotFoundError(error)) setIsMissing(true);
        else setDataError("We couldn't load this stall's products.");
      }
    };
    loadStallProducts();
    return () => {
      active = false;
    };
  }, [stallId]);

  useEffect(() => {
    // Opened from "Ask for best price" on a stall.
    if (new URLSearchParams(window.location.search).get("intent") !== "best-price") return;
    setDesktopTab("offers");
    setMobileSheet("offers");
  }, []);

  useEffect(() => {
    if (isMissing) return;
    let active = true;
    setChatMessages([]);

    const applyRoomState = (response: Awaited<ReturnType<typeof joinLiveSession>> | Awaited<ReturnType<typeof getLiveSessionState>>) => {
      const session = response.live_session;
      const sessionId = session.id ?? session.liveSessionId;
      if (sessionId) setLiveSessionId(sessionId);
      const pinnedProductId = session.pinnedProductId ?? session.pinned_product_id ?? response.pinned_product?.id;
      syncLiveSession({
        status: session.status,
        pinnedProductId,
        viewerCount: session.viewerCount ?? session.viewer_count
      });
      if (pinnedProductId) pinProduct(pinnedProductId);
      setPinnedProduct(response.pinned_product ?? null);
      if (response.messages) setChatMessages(response.messages);
      if (sessionId) {
        getBargainState(sessionId)
          .then((state) => {
            if (!active) return;
            setBargainState(state);
            syncOfferDraftFromBargainState(state);
            setBargainError("");
          })
          .catch(() => {
            if (active) setBargainError("Could not load offers.");
          });
      }
    };

    const joinRoom = async () => {
      try {
        setIsJoining(true);
        const response = await joinLiveSession(stallId);
        if (!active) return;
        applyRoomState(response);
        setLivekitConnection(response.livekit);
        setStreamError(response.livekit?.mode === "real" ? "" : "");
      } catch (error) {
        if (active) {
          setStreamError(error instanceof Error ? error.message : "Could not join stream. Please try again.");
          setLivekitConnection(null);
        }
      } finally {
        if (active) setIsJoining(false);
      }
    };

    const syncRoom = async () => {
      try {
        const [response, productsResponse] = await Promise.all([
          getLiveSessionState(stallId),
          getStallProducts(stallId)
        ]);
        if (!active) return;
        applyRoomState(response);
        setProductCatalog(productsResponse.filter((product) => product.status === "active"));
        const sessionId = response.live_session.id ?? response.live_session.liveSessionId;
        if (sessionId) {
          const messages = await getLiveMessages(sessionId);
          const state = await getBargainState(sessionId).catch(() => null);
          if (!active) return;
          setChatMessages(messages);
          if (state) {
            setBargainState(state);
            syncOfferDraftFromBargainState(state);
          }
          setChatError("");
        }
      } catch {
        if (active) setChatError("Chat is reconnecting…");
      }
    };

    joinRoom();
    const intervalId = window.setInterval(syncRoom, 2000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [isMissing, pinProduct, setChatMessages, stallId, syncLiveSession, syncOfferDraftFromBargainState]);

  const addProductToCart = useCallback(
    async (product: Product | null = featured, itemQuantity = quantity, shouldOpenCart = true) => {
      if (!product) {
        setDataError("Product is not available right now.");
        return false;
      }
      if (!productInStock(product)) {
        setDataError("This product is currently out of stock.");
        return false;
      }
      if (!currentUser) {
        addLocalItem({ id: product.id, title: product.title, price: product.price, quantity: itemQuantity, vendorName, image: productImage(product), vendorId: product.vendorId, stallId: product.stallId, deliveryCharge: product.courierCharge ?? 0, liveSessionId: liveSessionId || liveSession.id || undefined });
        if (shouldOpenCart) openCart();
        return true;
      }
      try {
        const items = await addCartItem(product.id, itemQuantity, liveSessionId || liveSession.id);
        setCartItems(items);
        if (shouldOpenCart) openCart();
        setDataError("");
        return true;
      } catch (error) {
        setDataError(error instanceof Error ? error.message : "Could not add product to cart.");
        return false;
      }
    },
    [addLocalItem, currentUser, featured, liveSession.id, liveSessionId, openCart, quantity, setCartItems, vendorName]
  );

  const buyNow = useCallback(
    async (product: Product | null = featured) => {
      const didAdd = await addProductToCart(product, quantity, false);
      if (didAdd) router.push("/checkout");
    },
    [addProductToCart, featured, quantity, router]
  );

  const submitBargainOffer = async () => {
    if (!bargainState?.session) {
      setBargainError("The vendor isn't taking offers yet.");
      return;
    }
    if (!currentUser || currentUser.role !== "user") {
      setBargainError("Log in as a shopper to make an offer.");
      return;
    }
    try {
      const state = await placeBargainOffer(bargainState.session.id, offerDraft);
      setBargainState(state);
      syncOfferDraftFromBargainState(state);
      setBargainError("");
    } catch (error) {
      setBargainError(error instanceof Error ? error.message : "Could not place offer.");
    }
  };

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = message.trim();
    if (!text) return;
    if (!canChat || !currentUser) {
      setChatError("Log in as a shopper to chat.");
      return;
    }
    const sessionId = liveSessionId || liveSession.id;
    if (!sessionId) {
      setChatError("Live chat is connecting. Try again in a moment.");
      return;
    }
    setIsSendingMessage(true);
    try {
      const savedMessage = await postLiveMessage(sessionId, {
        sender_id: currentUser.id,
        sender_name: currentUser.name,
        sender_role: "user",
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

  const leaveHref = stall?.exhibitionId ? `/exhibition/${stall.exhibitionId}` : "/exhibitions";

  const shareLive = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: `${vendorName} live on Ankita Designs`, url: window.location.href });
        return;
      }
      await navigator.clipboard.writeText(window.location.href);
      setShareStatus("Link copied");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setShareStatus("Could not copy the link");
    }
    window.setTimeout(() => setShareStatus(""), 2400);
  };

  if (isMissing) {
    return (
      <LiveFrame>
        <div className="grid min-h-[100dvh] place-items-center p-4">
          <h1 className="sr-only">Live room</h1>
          <AppEmptyState icon={Store} title="We couldn't open this live room" description="The stall may have closed, or the link is wrong." actionHref="/exhibitions" actionLabel="See events" className="w-full max-w-md" />
        </div>
      </LiveFrame>
    );
  }

  const isLive = liveStatus === "live";
  const chat = (
    <LiveChatPanel
      className="h-full"
      messages={chatMessages}
      message={message}
      setMessage={setMessage}
      onSubmit={submitMessage}
      isSending={isSendingMessage}
      errorText={chatError}
      disabledText={!currentUser ? "Log in to join the chat." : !canChat ? "Only shoppers can chat here." : !isLive ? "Chat opens when the vendor is live." : ""}
      loginHref={currentUser ? undefined : `/login?next=/live/${stallId}`}
    />
  );
  const products = <LiveProductList featuredId={featured?.id} products={productCatalog} onAdd={(product) => void addProductToCart(product, 1)} />;
  const offers = (
    <CustomerBargainPanel
      bargainState={bargainState}
      offerDraft={offerDraft}
      setOfferDraft={setOfferDraft}
      onPlaceOffer={submitBargainOffer}
      onAddToCart={() => void addProductToCart(featured, 1)}
      error={bargainError}
      loginHref={currentUser ? undefined : `/login?next=/live/${stallId}`}
    />
  );
  const video = (
    <div data-tour-id="live-video" className="absolute inset-0 bg-black">
      {livekitConnection?.mode === "real" ? (
        <UserLiveKitViewer connection={livekitConnection} className="h-full w-full" />
      ) : (
        <StreamStatus vendorName={vendorName} stall={stall} status={liveStatus} error={streamError} />
      )}
    </div>
  );
  const pinned = featured ? (
    <PinnedProduct product={featured} quantity={quantity} setQuantity={setQuantity} onAdd={() => void addProductToCart(featured)} onBuy={() => void buyNow(featured)} error={dataError} />
  ) : dataError ? (
    <Notice tone="error">{dataError}</Notice>
  ) : null;
  const actions = (
    <>
      <button type="button" onClick={shareLive} className={roundButton} aria-label="Share live room"><Share2 className="h-5 w-5" aria-hidden /></button>
      <button type="button" onClick={openCart} className={cn(roundButton, "relative")} aria-label={`Open cart, ${cartCount} items`}>
        <ShoppingBag className="h-5 w-5" aria-hidden />
        {cartCount ? <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground">{cartCount}</span> : null}
      </button>
    </>
  );
  const header = (
    <div className="flex items-center gap-2 p-3 pt-[calc(0.75rem+env(safe-area-inset-top))] sm:p-4">
      <Link href={leaveHref} className={roundButton} aria-label="Leave live room"><ArrowLeft className="h-5 w-5" aria-hidden /></Link>
      <div className="min-w-0 flex-1 rounded-control bg-black/60 px-3 py-1.5">
        <h1 className="truncate text-sm font-bold text-white sm:text-base">{vendorName}</h1>
        <p className="flex items-center gap-2 text-xs text-white/85">
          {isLive ? (
            <><LiveBadge label="LIVE" className="!min-h-5" /><span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" aria-hidden />{compactCount(viewerCount)}<span className="sr-only"> watching</span></span></>
          ) : liveStatus === "connecting" ? "Connecting…" : "Not live"}
        </p>
      </div>
      {actions}
    </div>
  );

  if (!experience) {
    return <LiveFrame><h1 className="sr-only">Live room</h1><div className="h-[100dvh]" role="status" aria-label="Loading live room" /></LiveFrame>;
  }

  if (experience === "desktop") {
    return (
      <LiveFrame>
        <main className="grid h-[100dvh] grid-cols-[minmax(0,1fr)_340px] gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-4 lg:p-4">
          <div className="relative overflow-hidden rounded-card border border-border">
            {video}
            <div className="absolute inset-x-0 top-0 z-10">{header}</div>
            {shareStatus ? <p role="status" className="absolute bottom-4 left-4 z-10 rounded-control bg-black/80 px-4 py-2 text-sm font-semibold text-white">{shareStatus}</p> : null}
          </div>
          <aside aria-label="Shop and chat" className="app-card flex min-h-0 flex-col overflow-hidden">
            <div role="tablist" aria-label="Live room" className="grid grid-cols-3 border-b border-border px-2">
              {([["chat", "Chat"], ["products", `Products (${productCatalog.length})`], ["offers", "Best price"]] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`live-tab-${key}`}
                  aria-controls="live-tabpanel"
                  aria-selected={desktopTab === key}
                  onClick={() => setDesktopTab(key)}
                  className={cn("min-h-12 border-b-2 px-1 text-sm font-semibold", desktopTab === key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground")}
                >
                  {label}
                </button>
              ))}
            </div>
            <div role="tabpanel" id="live-tabpanel" aria-labelledby={`live-tab-${desktopTab}`} className="min-h-0 flex-1 overflow-y-auto p-4">
              {desktopTab === "chat" ? chat : desktopTab === "products" ? products : offers}
            </div>
            {pinned ? <div className="border-t border-border p-4">{pinned}</div> : null}
          </aside>
        </main>
        <CartDrawer />
      </LiveFrame>
    );
  }

  return (
    <LiveFrame>
      <main className="relative flex h-[100dvh] flex-col overflow-hidden">
        {video}
        <div className="relative z-10">{header}</div>
        <div className="relative z-10 mt-auto grid gap-2 bg-gradient-to-t from-black via-black/80 to-transparent p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-10">
          {chatMessages.length ? (
            <ul aria-hidden className="pointer-events-none grid gap-1">
              {chatMessages.slice(-3).map((entry) => (
                <li key={entry.id} className="line-clamp-2 w-fit max-w-full rounded-control bg-black/70 px-3 py-1.5 text-sm text-white"><b className="mr-1.5 font-semibold text-gold">{entry.senderName}</b>{entry.message}</li>
              ))}
            </ul>
          ) : null}
          {shareStatus ? <p role="status" className="text-sm font-semibold text-white">{shareStatus}</p> : null}
          {pinned ? <div className="app-card p-3">{pinned}</div> : null}
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => setMobileSheet("chat")} className={buttonStyles("secondary", "!px-2")}>Chat</button>
            <button type="button" onClick={() => setMobileSheet("products")} className={buttonStyles("secondary", "!px-2")}>Products ({productCatalog.length})</button>
            <button type="button" onClick={() => setMobileSheet("offers")} className={buttonStyles("secondary", "!px-2")}>Best price</button>
          </div>
        </div>
      </main>
      <LiveBottomSheet open={mobileSheet === "chat"} title="Live chat" onClose={closeSheet}><div className="h-[52dvh]">{chat}</div></LiveBottomSheet>
      <LiveBottomSheet open={mobileSheet === "products"} title="Products" onClose={closeSheet}>{products}</LiveBottomSheet>
      <LiveBottomSheet open={mobileSheet === "offers"} title="Ask for a best price" onClose={closeSheet}>{offers}</LiveBottomSheet>
      <CartDrawer />
    </LiveFrame>
  );
}

const roundButton = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-black/60 text-white hover:bg-black/85";

/** Video looks best on black, so the live room uses the dark tokens in both themes. */
function LiveFrame({ children }: { children: ReactNode }) {
  return <div className="dark app-page" data-theme="dark">{children}</div>;
}

function StreamStatus({ vendorName, stall, status, error }: { vendorName: string; stall: Stall | null; status: LiveViewStatus; error: string }) {
  const image = stall?.bannerImage || stall?.image;
  return (
    <div className="relative grid h-full place-items-center overflow-hidden p-6 text-center max-md:pb-64">
      {image ? <AppImage src={image} alt="" fallbackSrc="/stalls/stall-placeholder.png" className="!absolute inset-0 h-full w-full !rounded-none scale-110 opacity-25 blur-xl" /> : null}
      <div className="relative max-w-sm" role="status">
        <p className="text-xl font-bold text-white">{status === "connecting" ? "Joining the live room…" : !stall ? "We can't reach this live room" : status === "live" ? "Video isn't available" : `${vendorName} isn't live right now`}</p>
        {status === "connecting" ? null : <p className="mt-2 text-sm leading-6 text-white/80">{!stall ? "Check your connection and try again." : status === "live" ? customerSafeLiveError(error, "You can still chat and shop while we try to get the video back.") : "You can look through their products in the meantime."}</p>}
      </div>
    </div>
  );
}

function PriceLine({ product }: { product: Product }) {
  const discounted = product.compareAtPrice > product.price;
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className="text-base font-bold text-foreground">{formatPrice(product.price)}</span>
      {discounted ? <span className="text-xs text-muted-foreground line-through">{formatPrice(product.compareAtPrice)}</span> : null}
      {productInStock(product) ? product.stock <= 5 ? <span className="text-xs font-semibold text-warning">Only {product.stock} left</span> : null : <span className="text-xs font-semibold text-destructive">Sold out</span>}
    </p>
  );
}

function PinnedProduct({ product, quantity, setQuantity, onAdd, onBuy, error }: { product: Product; quantity: number; setQuantity: (updater: (current: number) => number) => void; onAdd: () => void; onBuy: () => void; error: string }) {
  const inStock = productInStock(product);
  return (
    <section aria-label="Pinned product">
      <div className="flex gap-3">
        <AppImage src={productImage(product)} alt="" className="h-16 w-16 shrink-0 !rounded-control bg-muted" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-gold">Showing now</p>
          <h2 className="truncate text-sm font-bold text-foreground">{product.title}</h2>
          <PriceLine product={product} />
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <div className="flex shrink-0 items-center rounded-control border border-border">
          <button type="button" onClick={() => setQuantity((current) => Math.max(1, current - 1))} disabled={quantity <= 1} className="grid h-11 w-9 place-items-center disabled:text-muted-foreground" aria-label="Decrease quantity"><Minus className="h-4 w-4" aria-hidden /></button>
          <span className="min-w-5 text-center text-sm font-bold tabular-nums" aria-live="polite">{quantity}</span>
          <button type="button" onClick={() => setQuantity((current) => Math.min(Math.max(1, product.stock), current + 1))} disabled={quantity >= product.stock} className="grid h-11 w-9 place-items-center disabled:text-muted-foreground" aria-label="Increase quantity"><Plus className="h-4 w-4" aria-hidden /></button>
        </div>
        <button type="button" onClick={onAdd} disabled={!inStock} className={buttonStyles("secondary", "min-w-0 flex-1 !px-2")}>Add to cart</button>
        <button type="button" onClick={onBuy} disabled={!inStock} className={buttonStyles("primary", "min-w-0 flex-1 !px-2")}>Buy now</button>
      </div>
      {error ? <p role="alert" className="mt-2 text-sm font-medium text-destructive">{error}</p> : null}
    </section>
  );
}

function LiveProductList({ featuredId, products, onAdd }: { featuredId?: string; products: Product[]; onAdd: (product: Product) => void }) {
  if (!products.length) return <p className="py-10 text-center text-sm text-muted-foreground">This stall has no products yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {products.map((product) => (
        <li key={product.id} className="flex items-center gap-3 py-3 first:pt-0">
          <AppImage src={productImage(product)} alt="" className="h-16 w-16 shrink-0 !rounded-control bg-muted" />
          <div className="min-w-0 flex-1">
            {product.id === featuredId ? <p className="text-xs font-semibold text-gold">Showing now</p> : null}
            <h3 className="line-clamp-2 text-sm font-semibold leading-5 text-foreground">{product.title}</h3>
            <PriceLine product={product} />
          </div>
          <button type="button" onClick={() => onAdd(product)} disabled={!productInStock(product)} className={buttonStyles("secondary", "shrink-0 !px-4")} aria-label={`Add ${product.title} to cart`}>Add</button>
        </li>
      ))}
    </ul>
  );
}

function LiveBottomSheet({
  open,
  title,
  onClose,
  children
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<Element | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement;
    const panel = panelRef.current;
    window.setTimeout(() => panel?.focus(), 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>("button, [href], input, textarea, select, [tabindex]:not([tabindex='-1'])")
      ).filter((element) => !element.hasAttribute("disabled"));
      if (!focusable.length) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (previousFocusRef.current instanceof HTMLElement) {
        previousFocusRef.current.focus();
      }
    };
  }, [onClose, open]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[80] md:hidden">
          <motion.button
            type="button"
            aria-label="Close sheet"
            className="absolute inset-0 bg-black/55"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          />
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="live-sheet-title"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="absolute inset-x-0 bottom-0 flex max-h-[80dvh] flex-col rounded-t-card border border-border bg-card text-foreground shadow-strong outline-none"
          >
            <div className="flex items-center justify-between border-b border-border py-2 pl-4 pr-2">
              <h2 id="live-sheet-title" className="text-lg font-bold">{title}</h2>
              <button type="button" onClick={onClose} className="app-icon-button" aria-label={`Close ${title}`}>
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="min-h-0 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{children}</div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

function CustomerBargainPanel({
  bargainState,
  offerDraft,
  setOfferDraft,
  onPlaceOffer,
  onAddToCart,
  error,
  loginHref
}: {
  bargainState: BargainState | null;
  offerDraft: number;
  setOfferDraft: (value: number) => void;
  onPlaceOffer: () => void;
  onAddToCart: () => void;
  error: string;
  loginHref?: string;
}) {
  const session = bargainState?.session;
  const deal = bargainState?.myDeal;
  const step = session?.offerStep ?? 10;
  const minOffer = session?.minVisibleOffer ?? 0;
  const maxOffer = session?.sellingPrice ?? 0;
  const livePrice = session?.acceptedPrice ?? session?.sellingPrice ?? 0;
  const displayOffer = offerDraft || maxOffer || minOffer;
  const agreedSavings = deal ? Math.max(0, deal.sellingPrice - deal.agreedPrice) : 0;
  const agreedSavingsPercent = deal && deal.sellingPrice > 0 ? Math.round((agreedSavings / deal.sellingPrice) * 100) : 0;

  if (!session) {
    return <p className="py-8 text-center text-sm leading-6 text-muted-foreground">The vendor isn&apos;t taking offers yet. Ask in the chat, and the offer form opens here when they do.</p>;
  }

  return (
    <div>
      <dl className="grid gap-2 text-sm">
        {livePrice ? <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Live price</dt><dd className="font-bold">{formatPrice(livePrice)}</dd></div> : null}
        {bargainState?.currentHighestOffer ? <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Highest offer so far</dt><dd className="font-bold">{formatPrice(bargainState.currentHighestOffer)}</dd></div> : null}
        {session.counterPrice ? <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Vendor&apos;s price for you</dt><dd className="font-bold text-gold">{formatPrice(session.counterPrice)}</dd></div> : null}
      </dl>

      {deal ? (
        <>
          <Notice tone="success" className="mt-4">The vendor agreed to {formatPrice(deal.agreedPrice)}. You save {formatPrice(agreedSavings)}{agreedSavingsPercent ? ` (${agreedSavingsPercent}%)` : ""}.</Notice>
          <button type="button" onClick={onAddToCart} className={buttonStyles("primary", "mt-3 w-full")}>Add to cart at this price</button>
        </>
      ) : loginHref ? (
        <Link href={loginHref} className={buttonStyles("primary", "mt-4 w-full")}>Log in to make an offer</Link>
      ) : (
        <>
          <label className="mt-5 block text-sm font-semibold" htmlFor="live-offer-price">Your offer</label>
          <div className="mt-1.5 grid grid-cols-[auto_1fr_auto] gap-2">
            <button type="button" onClick={() => setOfferDraft(Math.max(minOffer, displayOffer - step))} className={buttonStyles("secondary", "!px-3")} aria-label={`Lower by ${formatPrice(step)}`}>−{formatPrice(step)}</button>
            <input id="live-offer-price" value={displayOffer || ""} onChange={(event) => setOfferDraft(Number(event.target.value.replace(/\D/g, "")))} inputMode="numeric" className="app-input min-h-11 min-w-0 px-2 text-center text-lg font-bold" aria-describedby="live-offer-range" />
            <button type="button" onClick={() => setOfferDraft(Math.min(maxOffer, displayOffer + step))} className={buttonStyles("secondary", "!px-3")} aria-label={`Raise by ${formatPrice(step)}`}>+{formatPrice(step)}</button>
          </div>
          <p id="live-offer-range" className="mt-1.5 text-sm text-muted-foreground">Between {formatPrice(minOffer)} and {formatPrice(maxOffer)}</p>
          <button type="button" onClick={onPlaceOffer} className={buttonStyles("primary", "mt-4 w-full")}>Send offer</button>
        </>
      )}

      {bargainState?.offerGroups.length ? (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Other offers</h3>
          <ul className="mt-2 grid gap-1.5 text-sm text-muted-foreground">
            {bargainState.offerGroups.slice(0, 4).map((group) => <li key={group.offerPrice} className="flex justify-between"><span>{formatPrice(group.offerPrice)}</span><span>{group.customers} {group.customers === 1 ? "person" : "people"}</span></li>)}
          </ul>
        </div>
      ) : null}
      {error ? <Notice tone="error" className="mt-3">{error}</Notice> : null}
    </div>
  );
}
