"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Bookmark, ChevronRight, Heart, LayoutDashboard, LogOut, ReceiptText, Send, Settings, Store, UserRound } from "lucide-react";
import { PageHeading, ShopperShell } from "@/components/layout/shopper-shell";
import { AppImage } from "@/components/ui/app-image";
import {
  AppEmptyState,
  AppLoadingState,
  AppStatusPill,
  LiveBadge,
  Notice,
  PremiumProductCard,
  ProductRail,
  StoryCircle,
  VendorBoutiqueHeader
} from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import {
  isApiNotFoundError,
  addCartItem,
  followVendor,
  getExhibitions,
  getFeed,
  getPostById,
  getProduct,
  getProducts,
  getPublicStalls,
  getStall,
  getStallProducts,
  getUserSocial,
  getVendorBySlug,
  getVendorOwnProfile,
  getVendorPostsBySlug,
  getVendorProductsBySlug,
  getVendorStallsBySlug,
  likePost,
  savePost,
  saveProduct,
  unfollowVendor,
  unlikePost,
  unsavePost,
  unsaveProduct
} from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";
import type { Exhibition, Product, SocialProfile, Stall, VendorPost, VendorPublicProfile } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";

type SocialPost = {
  id: string;
  realPostId?: string;
  product?: Product | null;
  vendorName: string;
  vendorSlug: string;
  vendorId?: string;
  stallId?: string | null;
  stall?: Stall | null;
  caption: string;
  mediaUrl: string;
  postType?: string;
  likeCount: number;
  saveCount: number;
  likedByMe: boolean;
  savedByMe: boolean;
  followingVendor: boolean;
  isRealPost: boolean;
};

type SocialData = {
  products: Product[];
  stalls: Stall[];
  exhibitions: Exhibition[];
  posts: SocialPost[];
  realPosts: VendorPost[];
};

function shuffleList<T>(items: T[]): T[] {
  return [...items].sort(() => Math.random() - 0.5);
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function vendorNameForProduct(product: Product, stalls: Stall[]) {
  const stall = stalls.find((item) => item.id === product.stallId);
  return stall?.vendorName || stall?.assignedVendorName || product.vendorName || stall?.name || "Vendor";
}

function postFromProduct(product: Product, stalls: Stall[]): SocialPost {
  const stall = stalls.find((item) => item.id === product.stallId);
  const vendorName = vendorNameForProduct(product, stalls);
  return {
    id: product.id,
    product,
    vendorName,
    vendorSlug: slugify(stall?.assignedVendorId || stall?.vendorId || vendorName || product.vendorId || product.stallId),
    vendorId: product.vendorId,
    stallId: product.stallId,
    stall,
    caption: product.description,
    mediaUrl: product.images[0] || "/products/product-placeholder.png",
    postType: "product",
    likeCount: 0,
    saveCount: 0,
    likedByMe: false,
    savedByMe: false,
    followingVendor: false,
    isRealPost: false
  };
}

function postFromVendorPost(post: VendorPost, stalls: Stall[]): SocialPost {
  const product = post.product ?? null;
  const vendorStalls = stalls.filter((item) => item.vendorId === post.vendorId);
  const stall = vendorStalls.find(isStallLive) ?? vendorStalls.find((item) => item.id === (post.stallId || product?.stallId)) ?? vendorStalls[0];
  const mediaUrl = post.thumbnailUrl || post.mediaUrls[0] || product?.images?.[0] || "/products/product-placeholder.png";
  return {
    id: post.id,
    realPostId: post.id,
    product,
    vendorName: post.vendor?.displayName || "Vendor",
    vendorSlug: post.vendor?.slug || slugify(post.vendorId),
    vendorId: post.vendorId,
    stallId: stall?.id || post.stallId || product?.stallId || null,
    stall,
    caption: post.caption,
    mediaUrl,
    postType: post.postType,
    likeCount: post.likeCount,
    saveCount: post.saveCount,
    likedByMe: post.likedByMe,
    savedByMe: post.savedByMe,
    followingVendor: post.followingVendor,
    isRealPost: true
  };
}

export function useSocialShoppingData(limitProducts = 30) {
  const [data, setData] = useState<SocialData>({ products: [], stalls: [], exhibitions: [], posts: [], realPosts: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.allSettled([getFeed({ limit: limitProducts }), getProducts(), getPublicStalls(), getExhibitions()])
      .then(([feedResult, productResult, stallResult, exhibitionResult]) => {
        if (!active) return;
        const realPosts = feedResult.status === "fulfilled" ? feedResult.value.posts : [];
        const activeProducts = productResult.status === "fulfilled" ? productResult.value.filter((product) => product.status === "active") : [];
        const products = shuffleList(activeProducts).slice(0, limitProducts);
        const stalls = stallResult.status === "fulfilled" ? stallResult.value : [];
        const exhibitions = exhibitionResult.status === "fulfilled" ? exhibitionResult.value.filter((item) => item.status !== "draft" && item.status !== "cancelled") : [];
        const linkedProductIds = new Set(realPosts.map((post) => post.productId).filter(Boolean));
        const cataloguePosts = shuffleList(activeProducts)
          .filter((product) => !linkedProductIds.has(product.id))
          .map((product) => postFromProduct(product, stalls));
        const posts = shuffleList([...realPosts.map((post) => postFromVendorPost(post, stalls)), ...cataloguePosts]);
        setData({ products, stalls, exhibitions, posts, realPosts });
        setNextCursor(feedResult.status === "fulfilled" ? feedResult.value.nextCursor ?? null : null);
        setError(
          feedResult.status === "rejected" && productResult.status === "rejected" && stallResult.status === "rejected" && exhibitionResult.status === "rejected"
            ? "We couldn't load products right now. Check your connection and try again."
            : ""
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [limitProducts]);

  const loadMore = useCallback(async () => {
    if (!nextCursor || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const response = await getFeed({ cursor: nextCursor, limit: limitProducts });
      setData((current) => {
        const knownPostIds = new Set(current.realPosts.map((post) => post.id));
        const newRealPosts = response.posts.filter((post) => !knownPostIds.has(post.id));
        return {
          ...current,
          realPosts: [...current.realPosts, ...newRealPosts],
          posts: [...current.posts, ...newRealPosts.map((post) => postFromVendorPost(post, current.stalls))]
        };
      });
      setNextCursor(response.nextCursor ?? null);
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load more posts.");
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, limitProducts, nextCursor]);

  return { ...data, isLoading, isLoadingMore, hasMore: Boolean(nextCursor), loadMore, error };
}

export function StoriesRow({ stalls, exhibitions }: { stalls: Stall[]; exhibitions: Exhibition[] }) {
  const stories = useMemo(() => {
    const vendorStories = stalls.map((stall) => ({
      id: stall.id,
      href: isStallLive(stall) ? `/live/${stall.id}` : `/stalls/${stall.id}/store`,
      title: stall.vendorName || stall.assignedVendorName || stall.name,
      image: stall.vendorLogo || stall.bannerImage || stall.image,
      live: isStallLive(stall)
    }));
    const eventStories = exhibitions.map((exhibition) => ({
      id: exhibition.id,
      href: `/exhibition/${exhibition.id}`,
      title: exhibition.title,
      image: exhibition.bannerImage,
      live: false
    }));
    return [...vendorStories.filter((story) => story.live), ...vendorStories.filter((story) => !story.live), ...eventStories].slice(0, 24);
  }, [exhibitions, stalls]);

  if (!stories.length) return null;

  return (
    <section aria-label="Stalls and events">
      <div className="app-no-scrollbar app-fade-x -mx-1 flex snap-x gap-3 overflow-x-auto px-1 py-1 pr-10">
        {stories.map((story) => (
          <StoryCircle key={`${story.href}-${story.id}`} href={story.href} image={story.image} title={story.title} live={story.live} />
        ))}
      </div>
    </section>
  );
}

function goToLogin(next: string) {
  window.location.href = `/login?next=${encodeURIComponent(next)}`;
}

export function FeedCard({ post }: { post: SocialPost }) {
  const currentUser = useExpoStore((state) => state.currentUser);
  const [viewPost, setViewPost] = useState(post);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState("");
  const { addToCart, adding } = useAddToCart((text) => setMessage({ text, error: true }));
  const product = viewPost.product;
  const vendorPath = `/v/${viewPost.vendorSlug}`;
  const path = viewPost.realPostId ? `/p/${viewPost.realPostId}` : product ? `/product/${product.id}` : vendorPath;
  const discount = product && product.compareAtPrice > product.price ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100) : 0;

  useEffect(() => {
    setViewPost(post);
  }, [post]);

  const act = async (name: string, next: string, action: () => Promise<void>) => {
    if (!currentUser) return goToLogin(next);
    setBusy(name);
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "That did not work. Please try again.", error: true });
    } finally {
      setBusy("");
    }
  };

  const toggleLike = () =>
    act("like", path, async () => {
      if (!viewPost.realPostId) return;
      setViewPost(postFromVendorPost(viewPost.likedByMe ? await unlikePost(viewPost.realPostId) : await likePost(viewPost.realPostId), viewPost.stall ? [viewPost.stall] : []));
    });

  const toggleSave = () =>
    act("save", path, async () => {
      if (viewPost.realPostId) {
        setViewPost(postFromVendorPost(viewPost.savedByMe ? await unsavePost(viewPost.realPostId) : await savePost(viewPost.realPostId), viewPost.stall ? [viewPost.stall] : []));
      } else if (product) {
        await (viewPost.savedByMe ? unsaveProduct(product.id) : saveProduct(product.id));
        setViewPost((current) => ({ ...current, savedByMe: !current.savedByMe }));
      }
    });

  const toggleFollow = () =>
    act("follow", vendorPath, async () => {
      if (!viewPost.vendorId) return;
      await (viewPost.followingVendor ? unfollowVendor(viewPost.vendorId) : followVendor(viewPost.vendorId));
      setViewPost((current) => ({ ...current, followingVendor: !current.followingVendor }));
    });

  const sharePost = async () => {
    const url = new URL(path, window.location.origin).toString();
    setMessage(null);
    try {
      if (navigator.share) {
        await navigator.share({ title: product?.title || viewPost.vendorName, text: viewPost.caption, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMessage({ text: "Link copied." });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage({ text: "Could not share this post.", error: true });
    }
  };

  return (
    <article className="app-card overflow-hidden">
      <header className="flex items-center gap-3 p-3 sm:px-4">
        <Link href={vendorPath} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-control">
          <VendorAvatar name={viewPost.vendorName} image={viewPost.stall?.vendorLogo} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-bold text-foreground">{viewPost.vendorName}</span>
            {viewPost.stall?.category ? <span className="block truncate text-xs text-muted-foreground">{viewPost.stall.category}</span> : null}
          </span>
        </Link>
        {isStallLive(viewPost.stall) && viewPost.stallId ? (
          <Link href={`/live/${viewPost.stallId}`} className="inline-flex min-h-11 items-center rounded-control"><LiveBadge label="Watch live" /></Link>
        ) : viewPost.vendorId ? (
          <button type="button" onClick={toggleFollow} disabled={busy === "follow"} aria-pressed={viewPost.followingVendor} className={buttonStyles("secondary", "px-4")}>
            {viewPost.followingVendor ? "Following" : "Follow"}
          </button>
        ) : null}
      </header>

      <Link href={path} className="relative block aspect-square bg-muted" aria-label={`Open ${product?.title || "post"}`}>
        <AppImage src={viewPost.mediaUrl} alt={product?.title || viewPost.caption || viewPost.vendorName} className="absolute inset-0 h-full w-full !rounded-none" />
        {discount ? <span className="absolute left-3 top-3 rounded-md bg-primary px-2 py-1 text-xs font-semibold text-primary-foreground">{discount}% off</span> : null}
      </Link>

      <div className="px-3 pb-4 pt-1.5 sm:px-4">
        <div className="-mx-2 flex items-center">
          {viewPost.realPostId ? (
            <>
              <button type="button" onClick={toggleLike} disabled={busy === "like"} aria-pressed={viewPost.likedByMe} aria-label={viewPost.likedByMe ? "Unlike" : "Like"} className={cn("app-icon-button", viewPost.likedByMe && "text-primary")}>
                <Heart className={cn("h-6 w-6", viewPost.likedByMe && "fill-current")} aria-hidden />
              </button>
              {viewPost.likeCount ? <span className="mr-2 text-sm font-semibold">{viewPost.likeCount}<span className="sr-only"> likes</span></span> : null}
            </>
          ) : null}
          <button type="button" onClick={sharePost} className="app-icon-button" aria-label="Share">
            <Send className="h-[22px] w-[22px]" aria-hidden />
          </button>
          <button type="button" onClick={toggleSave} disabled={busy === "save"} aria-pressed={viewPost.savedByMe} aria-label={viewPost.savedByMe ? "Remove from saved" : "Save"} className={cn("app-icon-button ml-auto", viewPost.savedByMe && "text-primary")}>
            <Bookmark className={cn("h-6 w-6", viewPost.savedByMe && "fill-current")} aria-hidden />
          </button>
        </div>

        {product ? (
          <div className="mt-1 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <Link href={`/product/${product.id}`} className="line-clamp-2 py-1 text-base font-bold leading-6 text-foreground hover:text-primary">{product.title}</Link>
              <Price product={product} className="mt-0.5" />
            </div>
            <button type="button" onClick={() => void addToCart(product, viewPost.vendorName)} disabled={adding || product.stock <= 0} className={buttonStyles("primary", "shrink-0")}>
              {product.stock <= 0 ? "Sold out" : adding ? "Adding…" : "Add to cart"}
            </button>
          </div>
        ) : null}
        {viewPost.caption ? <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">{viewPost.caption}</p> : null}
        {message ? <Notice tone={message.error ? "error" : "success"} className="mt-3">{message.text}</Notice> : null}
      </div>
    </article>
  );
}

function isStallLive(stall?: Stall | null) {
  return stall?.liveStatus === "live" || stall?.status === "live";
}

/** Guests get a local cart and are asked to log in at checkout; members use the server cart. */
export function useAddToCart(onError: (message: string) => void) {
  const currentUser = useExpoStore((state) => state.currentUser);
  const setCartItems = useExpoStore((state) => state.setCartItems);
  const addLocalItem = useExpoStore((state) => state.addToCart);
  const openCart = useExpoStore((state) => state.openCart);
  const [addingId, setAddingId] = useState("");

  const addToCart = async (product: Product, vendorName: string) => {
    if (!currentUser) {
      addLocalItem({
        id: product.id,
        title: product.title,
        price: product.price,
        quantity: 1,
        vendorName,
        image: product.images[0] || "/products/product-placeholder.png",
        vendorId: product.vendorId,
        stallId: product.stallId,
        deliveryCharge: product.courierCharge ?? 0
      });
      openCart();
      return;
    }
    setAddingId(product.id);
    try {
      setCartItems(await addCartItem(product.id, 1));
      openCart();
    } catch (error) {
      onError(error instanceof Error ? error.message : "Could not add this product to your cart.");
    } finally {
      setAddingId("");
    }
  };

  return { addToCart, addingId, adding: Boolean(addingId) };
}

function VendorAvatar({ name, image, className }: { name: string; image?: string | null; className?: string }) {
  return (
    <span className={cn("grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-secondary text-sm font-bold text-secondary-foreground", className)}>
      {image ? <AppImage src={image} alt="" fallbackSrc="/avatars/default-avatar.png" className="h-full w-full !rounded-full" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

function Price({ product, className, large = false }: { product: Product; className?: string; large?: boolean }) {
  return (
    <p className={cn("flex flex-wrap items-baseline gap-x-2", className)}>
      <span className={cn("font-bold text-foreground", large ? "text-3xl" : "text-lg")}>{formatPrice(product.price)}</span>
      {product.compareAtPrice > product.price ? <span className="text-sm text-muted-foreground line-through">{formatPrice(product.compareAtPrice)}</span> : null}
    </p>
  );
}

export function ExploreGrid({ posts }: { posts: SocialPost[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
      {posts.map((post) =>
        post.product && !post.realPostId ? (
          <PremiumProductCard
            key={post.id}
            href={`/product/${post.product.id}`}
            image={post.mediaUrl}
            title={post.product.title}
            price={post.product.price}
            compareAtPrice={post.product.compareAtPrice}
            stock={post.product.stock}
            vendorName={post.vendorName}
          />
        ) : (
          <Link key={post.id} href={post.realPostId ? `/p/${post.realPostId}` : `/v/${post.vendorSlug}`} className="app-card app-hover-lift group flex flex-col overflow-hidden">
            <AppImage src={post.mediaUrl} alt="" className="aspect-square w-full !rounded-none bg-muted" />
            <span className="block p-3">
              <span className="block truncate text-xs text-muted-foreground">{post.vendorName}</span>
              <span className="mt-0.5 line-clamp-2 text-sm font-semibold leading-5 text-foreground group-hover:text-primary">{post.product?.title || post.caption || "View post"}</span>
              {post.product ? <span className="mt-2 block text-base font-bold">{formatPrice(post.product.price)}</span> : null}
            </span>
          </Link>
        )
      )}
    </div>
  );
}

export function FeedSidebar({ stalls, exhibitions }: { stalls: Stall[]; exhibitions: Exhibition[] }) {
  const sortedStalls = [...stalls].sort((a, b) => Number(isStallLive(b)) - Number(isStallLive(a))).slice(0, 5);
  return (
    <aside className="sticky top-24 hidden h-fit gap-6 lg:grid">
      {sortedStalls.length ? (
        <section className="app-card p-4">
          <h2 className="px-2 text-base font-bold text-foreground">Stalls to visit</h2>
          <ul className="mt-2">
            {sortedStalls.map((stall) => (
              <li key={stall.id}>
                <Link href={isStallLive(stall) ? `/live/${stall.id}` : `/stalls/${stall.id}/store`} className="flex min-h-14 items-center gap-3 rounded-control px-2 py-1.5 hover:bg-muted">
                  <VendorAvatar name={stall.vendorName || stall.name} image={stall.vendorLogo || stall.bannerImage || stall.image} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-foreground">{stall.vendorName || stall.assignedVendorName || stall.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{stall.category}</span>
                  </span>
                  {isStallLive(stall) ? <LiveBadge label="Live" /> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {exhibitions.length ? (
        <section className="app-card p-4">
          <h2 className="px-2 text-base font-bold text-foreground">Events</h2>
          <ul className="mt-2">
            {exhibitions.slice(0, 4).map((event) => (
              <li key={event.id}>
                <Link href={`/exhibition/${event.id}`} className="flex min-h-12 items-center justify-between gap-3 rounded-control px-2 py-1.5 hover:bg-muted">
                  <span className="line-clamp-2 text-sm font-semibold text-foreground">{event.title}</span>
                  <AppStatusPill status={event.status === "scheduled" ? "upcoming" : event.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </aside>
  );
}

export function PostDetailView({ postId }: { postId: string }) {
  const [socialPost, setSocialPost] = useState<SocialPost | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    // Stalls only add "Watch live" and the shop logo, so the post still opens without them.
    Promise.all([getPostById(postId), getPublicStalls().catch(() => [])])
      .then(([post, stalls]) => active && setSocialPost(postFromVendorPost(post, stalls)))
      .catch((errorValue) => active && setError(isApiNotFoundError(errorValue) ? "This post may have been removed, or the link is wrong." : "Check your connection and reload the page."));
    return () => {
      active = false;
    };
  }, [postId]);

  return (
    <ShopperShell back={{ href: "/explore", label: "Explore" }}>
      <div className="mx-auto max-w-xl">
        <h1 className="sr-only">{socialPost ? `Post by ${socialPost.vendorName}` : "Post"}</h1>
        {socialPost ? <FeedCard post={socialPost} /> : error ? <AppEmptyState title="We couldn't open this post" description={error} actionHref="/explore" actionLabel="Explore products" /> : <div className="app-skeleton h-[620px] rounded-card" role="status" aria-label="Loading post" />}
      </div>
    </ShopperShell>
  );
}

export function ProductDetailView({ productId }: { productId: string }) {
  const currentUser = useExpoStore((state) => state.currentUser);
  const [product, setProduct] = useState<Product | null>(null);
  const [stall, setStall] = useState<Stall | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [image, setImage] = useState(0);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  const { addToCart, adding } = useAddToCart(setMessage);

  useEffect(() => {
    let active = true;
    setProduct(null);
    setStall(null);
    setRelated([]);
    setImage(0);
    setError("");
    getProduct(productId)
      .then(async (response) => {
        if (!active) return;
        setProduct(response);
        const [stallResponse, products] = await Promise.all([getStall(response.stallId).catch(() => null), getStallProducts(response.stallId).catch(() => [])]);
        if (!active) return;
        setStall(stallResponse);
        setRelated(products.filter((item) => item.id !== response.id && item.status === "active").slice(0, 8));
      })
      .catch((errorValue) => active && setError(isApiNotFoundError(errorValue) ? "It may have sold out or been removed by the vendor." : "Check your connection and reload the page."));
    return () => {
      active = false;
    };
  }, [productId]);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    getUserSocial()
      .then((social) => active && setSaved(social.savedProducts.some((item) => item.id === productId)))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [currentUser, productId]);

  const toggleSave = async () => {
    if (!currentUser) return goToLogin(`/product/${productId}`);
    setMessage("");
    try {
      await (saved ? unsaveProduct(productId) : saveProduct(productId));
      setSaved(!saved);
    } catch (errorValue) {
      setMessage(errorValue instanceof Error ? errorValue.message : "Could not update saved products.");
    }
  };

  const vendorName = product ? vendorNameForProduct(product, stall ? [stall] : []) : "";
  const images = product?.images.length ? product.images : ["/products/product-placeholder.png"];

  return (
    <ShopperShell back={{ href: "/explore", label: "Explore" }}>
      {error ? (
        <>
          <h1 className="sr-only">Product unavailable</h1>
          <AppEmptyState title="We couldn't open this product" description={error} actionHref="/explore" actionLabel="Explore products" />
        </>
      ) : !product ? (
        <div className="grid gap-6 md:grid-cols-2 lg:gap-10" role="status" aria-label="Loading product">
          <div className="app-skeleton aspect-square rounded-card" />
          <div className="app-skeleton h-72 rounded-card" />
        </div>
      ) : (
        <>
          <div className="grid gap-6 md:grid-cols-2 lg:gap-10">
            <div>
              <AppImage key={images[image]} src={images[image]} alt={product.title} priority className="aspect-square w-full bg-muted" />
              {images.length > 1 ? (
                <div className="app-no-scrollbar mt-3 flex gap-2 overflow-x-auto p-1">
                  {images.map((src, index) => (
                    <button key={src} type="button" onClick={() => setImage(index)} aria-label={`Show image ${index + 1} of ${images.length}`} aria-pressed={index === image} className={cn("h-16 w-16 shrink-0 overflow-hidden rounded-control border-2", index === image ? "border-primary" : "border-border")}>
                      <AppImage src={src} alt="" className="h-full w-full !rounded-none" />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="md:py-2">
              <h1 className="text-2xl font-bold leading-tight tracking-tight text-foreground lg:text-3xl">{product.title}</h1>
              <Price product={product} large className="mt-3" />
              <p className={cn("mt-2 text-sm font-semibold", product.stock <= 0 ? "text-destructive" : product.stock <= 5 ? "text-warning" : "text-success")}>
                {product.stock <= 0 ? "Sold out" : product.stock <= 5 ? `Only ${product.stock} left` : "In stock"}
              </p>
              <div className="mt-5 flex gap-2">
                <button type="button" onClick={() => void addToCart(product, vendorName)} disabled={adding || product.stock <= 0} className={buttonStyles("primary", "min-h-12 flex-1")}>
                  {product.stock <= 0 ? "Sold out" : adding ? "Adding…" : "Add to cart"}
                </button>
                <button type="button" onClick={toggleSave} aria-pressed={saved} className={buttonStyles("secondary", "min-h-12 gap-2 px-4")}>
                  <Bookmark className={cn("h-5 w-5", saved && "fill-current text-primary")} aria-hidden />
                  {saved ? "Saved" : "Save"}
                </button>
              </div>
              {message ? <Notice tone="error" className="mt-3">{message}</Notice> : null}
              {product.description ? <p className="mt-6 whitespace-pre-line text-base leading-7 text-foreground">{product.description}</p> : null}
              <div className="mt-6 flex items-center gap-3 border-t border-border pt-5">
                <VendorAvatar name={vendorName} image={stall?.vendorLogo} className="h-12 w-12" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-muted-foreground">Sold by</p>
                  <p className="truncate font-bold text-foreground">{vendorName}</p>
                </div>
                <Link href={isStallLive(stall) ? `/live/${product.stallId}` : `/stalls/${product.stallId}/store`} className={buttonStyles("secondary", "px-4")}>
                  {isStallLive(stall) ? "Watch live" : "Visit stall"}
                </Link>
              </div>
            </div>
          </div>
          {related.length ? <ProductShelf title={`More from ${vendorName}`} products={related} className="mt-10" /> : null}
        </>
      )}
    </ShopperShell>
  );
}

function ProductShelf({ title, products, className }: { title: string; products: Product[]; className?: string }) {
  return (
    <ProductRail title={title} className={className}>
      {products.map((item) => (
        <PremiumProductCard key={item.id} href={`/product/${item.id}`} image={item.images[0]} title={item.title} price={item.price} compareAtPrice={item.compareAtPrice} stock={item.stock} className="w-44 shrink-0 snap-start sm:w-52" />
      ))}
    </ProductRail>
  );
}

export function VendorProfileView({ vendorSlug }: { vendorSlug: string }) {
  const [profile, setProfile] = useState<VendorPublicProfile | null>(null);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stalls, setStalls] = useState<Stall[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [followMessage, setFollowMessage] = useState("");
  const currentUser = useExpoStore((state) => state.currentUser);
  const currentVendor = useExpoStore((state) => state.currentVendor);
  const fallback = useSocialShoppingData(80);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    Promise.all([getVendorBySlug(vendorSlug), getVendorPostsBySlug(vendorSlug), getVendorProductsBySlug(vendorSlug), getVendorStallsBySlug(vendorSlug)])
      .then(([profileResponse, postResponse, productResponse, stallResponse]) => {
        if (!active) return;
        setProfile(profileResponse);
        setPosts(postResponse.map((post) => postFromVendorPost(post, stallResponse)));
        setProducts(productResponse);
        setStalls(stallResponse);
      })
      .catch(() => undefined) // Falls through to catalogue data, then to the "not found" state below.
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [vendorSlug]);

  // Catalogue items link to vendors by a slug made from their name, which the vendor API may not know.
  const fallbackPosts = useMemo(() => fallback.posts.filter((post) => post.vendorSlug === vendorSlug), [fallback.posts, vendorSlug]);
  const fallbackStall = useMemo(() => fallback.stalls.find((stall) => slugify(stall.assignedVendorId || stall.vendorId || stall.vendorName || stall.assignedVendorName || stall.name) === vendorSlug), [fallback.stalls, vendorSlug]);
  const visiblePosts = profile ? posts : fallbackPosts;
  const vendorName = profile?.displayName || visiblePosts[0]?.vendorName || fallbackStall?.vendorName || fallbackStall?.assignedVendorName || fallbackStall?.name || "";
  const liveStall = stalls.find(isStallLive);
  const storeStall = stalls[0] || fallbackStall;
  const isOwnProfile = Boolean(currentVendor?.id && profile?.vendorId === currentVendor.id);

  const toggleFollow = async () => {
    if (!profile) return;
    if (!currentUser) return goToLogin(`/v/${vendorSlug}`);
    setFollowMessage("");
    try {
      const result = profile.followingByMe ? await unfollowVendor(profile.vendorId) : await followVendor(profile.vendorId);
      setProfile({ ...profile, followingByMe: result.following, followerCount: result.followerCount });
    } catch (errorValue) {
      setFollowMessage(errorValue instanceof Error ? errorValue.message : "Could not update who you follow.");
    }
  };

  if (!vendorName) {
    return (
      <ShopperShell back={{ href: "/explore", label: "Explore" }}>
        <h1 className="sr-only">Vendor</h1>
        {isLoading || fallback.isLoading ? (
          <div className="app-skeleton h-96 rounded-card" role="status" aria-label="Loading vendor" />
        ) : (
          <AppEmptyState icon={Store} title="We couldn't find this vendor" description="They may have closed their stall, or the link is wrong." actionHref="/explore" actionLabel="Explore products" />
        )}
      </ShopperShell>
    );
  }

  return (
    <ShopperShell back={{ href: "/explore", label: "Explore" }}>
      <VendorBoutiqueHeader
        banner={profile?.bannerImageUrl || fallbackStall?.bannerImage || fallbackStall?.image}
        logo={profile?.profileImageUrl || fallbackStall?.vendorLogo}
        title={vendorName || "Vendor"}
        category={profile?.category || fallbackStall?.category}
        description={profile?.bio}
        live={Boolean(liveStall)}
        verified={Boolean(profile)}
        stats={
          profile
            ? [
                { label: profile.followerCount === 1 ? "follower" : "followers", value: profile.followerCount },
                { label: profile.productCount === 1 ? "product" : "products", value: profile.productCount },
                { label: profile.postCount === 1 ? "post" : "posts", value: profile.postCount }
              ]
            : undefined
        }
        actions={
          <>
            {liveStall ? <Link href={`/live/${liveStall.id}`} className={buttonStyles("primary")}>Watch live</Link> : null}
            {isOwnProfile ? (
              <Link href="/vendor/profile" className={buttonStyles("secondary")}>Edit profile</Link>
            ) : profile ? (
              <button type="button" onClick={toggleFollow} aria-pressed={profile.followingByMe} className={buttonStyles(liveStall || profile.followingByMe ? "secondary" : "primary")}>{profile.followingByMe ? "Following" : "Follow"}</button>
            ) : null}
            {storeStall ? <Link href={`/stalls/${storeStall.id}/store`} className={buttonStyles("secondary")}>Visit stall</Link> : null}
          </>
        }
      />
      {followMessage ? <Notice tone="error" className="mt-3">{followMessage}</Notice> : null}
      {products.length ? <ProductShelf title="Products" products={products} className="mt-8" /> : null}
      <section className="mt-8">
        <h2 className="mb-3 text-lg font-bold text-foreground sm:text-xl">{profile ? "Posts" : "Products"}</h2>
        {visiblePosts.length ? <ExploreGrid posts={visiblePosts} /> : <AppEmptyState compact title="No posts yet" description={`${vendorName} hasn't posted anything yet.`} />}
      </section>
    </ShopperShell>
  );
}

export function CustomerProfileView() {
  const currentUser = useExpoStore((state) => state.currentUser);
  const currentVendor = useExpoStore((state) => state.currentVendor);
  const logout = useExpoStore((state) => state.logout);
  const [mounted, setMounted] = useState(false);
  const [social, setSocial] = useState<SocialProfile | null>(null);
  const [vendorProfile, setVendorProfile] = useState<VendorPublicProfile | null>(null);
  const [error, setError] = useState("");
  const role = currentUser?.role;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!role || role === "admin") return;
    let active = true;
    const load = role === "vendor" ? getVendorOwnProfile().then((response) => active && setVendorProfile(response)) : getUserSocial().then((response) => active && setSocial(response));
    load.catch((errorValue) => active && setError(errorValue instanceof Error ? errorValue.message : "Could not load your profile."));
    return () => {
      active = false;
    };
  }, [role]);

  if (!mounted) return <ShopperShell><h1 className="sr-only">Profile</h1><AppLoadingState /></ShopperShell>;

  if (!currentUser) {
    return (
      <ShopperShell>
        <PageHeading title="Profile" />
        <AppEmptyState icon={UserRound} title="Log in to see your profile" description="Your orders, saved products and the vendors you follow are kept here." actionHref="/login?next=/profile" actionLabel="Log in" />
        <Link href="/settings" className={buttonStyles("ghost", "mx-auto mt-4 flex w-fit gap-2")}><Settings className="h-4 w-4" aria-hidden />Appearance settings</Link>
      </ShopperShell>
    );
  }

  const isVendor = role === "vendor";
  const name = isVendor ? vendorProfile?.displayName || currentVendor?.displayName || currentVendor?.businessName || currentUser.name : currentUser.name;
  const links = isVendor
    ? [
        { href: "/vendor", label: "Dashboard", icon: LayoutDashboard },
        { href: "/vendor/profile", label: "Edit profile", icon: UserRound },
        ...(vendorProfile ? [{ href: `/v/${vendorProfile.slug}`, label: "View public profile", icon: Store }] : []),
        { href: "/settings", label: "Settings", icon: Settings }
      ]
    : [
        ...(role === "admin" ? [{ href: "/admin", label: "Admin dashboard", icon: LayoutDashboard }] : [{ href: "/orders", label: "Your orders", icon: ReceiptText }]),
        { href: "/settings", label: "Settings", icon: Settings }
      ];
  const stats = vendorProfile
    ? [["Followers", vendorProfile.followerCount], ["Products", vendorProfile.productCount], ["Posts", vendorProfile.postCount]]
    : social
      ? [["Following", social.counts.followedVendors], ["Saved products", social.counts.savedProducts], ["Saved posts", social.counts.savedPosts]]
      : [];

  return (
    <ShopperShell>
      <div className="grid items-start gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <section className="app-card p-5">
          <div className="flex items-center gap-4">
            <VendorAvatar name={name} image={isVendor ? vendorProfile?.profileImageUrl : currentUser.avatar} className="h-16 w-16 text-xl" />
            <div className="min-w-0">
              <h1 className="break-words text-xl font-bold leading-tight text-foreground">{name}</h1>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">{currentUser.email}</p>
            </div>
          </div>
          {stats.length ? (
            <dl className="mt-5 grid grid-cols-3 gap-2 border-y border-border py-4 text-center">
              {stats.map(([label, value]) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-lg font-bold text-foreground">{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <nav className="mt-3 grid" aria-label="Your account">
            {links.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} className="flex min-h-12 items-center gap-3 rounded-control px-2 text-sm font-semibold text-foreground hover:bg-muted">
                <Icon className="h-5 w-5 text-muted-foreground" aria-hidden />
                <span className="flex-1">{label}</span>
                <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
              </Link>
            ))}
            <button
              type="button"
              onClick={() => {
                logout();
                window.location.href = "/";
              }}
              className="flex min-h-12 items-center gap-3 rounded-control px-2 text-sm font-semibold text-destructive hover:bg-destructive/10"
            >
              <LogOut className="h-5 w-5" aria-hidden />
              Log out
            </button>
          </nav>
        </section>

        <div className="grid min-w-0 gap-8">
          {error ? <Notice tone="error">{error}</Notice> : null}
          {isVendor && (vendorProfile?.bio || currentVendor?.businessDescription) ? (
            <section className="app-card p-5">
              <h2 className="text-lg font-bold">About</h2>
              <p className="mt-2 text-sm leading-6 text-foreground">{vendorProfile?.bio || currentVendor?.businessDescription}</p>
            </section>
          ) : null}
          {role === "user" && !social && !error ? <AppLoadingState /> : null}
          {social ? (
            <>
              <ProfileList title="Vendors you follow" empty="Follow a vendor and they will show up here." count={social.followedVendors.length}>
                {social.followedVendors.map((vendor) => (
                  <ProfileRow key={vendor.id} href={`/v/${vendor.slug}`} title={vendor.displayName} detail={vendor.category || "Vendor"} media={<VendorAvatar name={vendor.displayName} className="h-12 w-12" />} />
                ))}
              </ProfileList>
              <ProfileList title="Saved products" empty="Tap Save on a product to keep it here." count={social.savedProducts.length}>
                {social.savedProducts.map((product) => (
                  <ProfileRow key={product.id} href={`/product/${product.id}`} title={product.title} detail={formatPrice(product.price)} media={<AppImage src={product.images[0]} alt="" className="h-12 w-12 !rounded-control" />} />
                ))}
              </ProfileList>
              <ProfileList title="Saved posts" empty="Tap Save on a post to keep it here." count={social.savedPosts.length}>
                {social.savedPosts.map((post) => (
                  <ProfileRow key={post.id} href={`/p/${post.id}`} title={post.vendor?.displayName || "Vendor post"} detail={post.caption} media={<AppImage src={post.thumbnailUrl || post.mediaUrls[0] || post.product?.images?.[0] || "/products/product-placeholder.png"} alt="" className="h-12 w-12 !rounded-control" />} />
                ))}
              </ProfileList>
            </>
          ) : null}
        </div>
      </div>
    </ShopperShell>
  );
}

function ProfileList({ title, empty, count, children }: { title: string; empty: string; count: number; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-bold text-foreground">{title}</h2>
      {count ? <ul className="mt-3 grid gap-3 sm:grid-cols-2">{children}</ul> : <p className="mt-2 rounded-control border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">{empty}</p>}
    </section>
  );
}

function ProfileRow({ href, title, detail, media }: { href: string; title: string; detail: string; media: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="app-card app-hover-lift flex items-center gap-3 p-3">
        <span className="shrink-0">{media}</span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-foreground">{title}</span>
          <span className="block truncate text-sm text-muted-foreground">{detail}</span>
        </span>
      </Link>
    </li>
  );
}
