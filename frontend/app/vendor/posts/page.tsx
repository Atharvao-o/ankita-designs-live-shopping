"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Newspaper } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppImage } from "@/components/ui/app-image";
import { AppEmptyState, AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, Field, fieldClass } from "@/components/ui/workspace";
import { ImageCropUpload } from "@/components/uploads/image-crop-upload";
import { archiveVendorPost, createVendorPost, getVendorOwnPosts, getVendorProducts, publishVendorPost } from "@/lib/api";
import type { Product, VendorPost, VendorPostType } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

const postTypes: VendorPostType[] = ["product", "offer", "announcement", "live", "event"];

export default function VendorPostsPage() {
  const [posts, setPosts] = useState<VendorPost[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [postType, setPostType] = useState<VendorPostType>("product");
  const [caption, setCaption] = useState("");
  const [mediaUrls, setMediaUrls] = useState<string[]>([]);
  const [productId, setProductId] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadData = async () => {
    setIsLoading(true);
    setError("");
    try {
      const [postResponse, productResponse] = await Promise.all([getVendorOwnPosts(), getVendorProducts()]);
      setPosts(postResponse);
      setProducts(productResponse);
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load posts.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const createDraft = async () => {
    setIsSaving(true);
    setMessage("");
    setError("");
    try {
      const post = await createVendorPost({
        postType,
        caption,
        mediaUrls,
        thumbnailUrl: mediaUrls[0] || null,
        productId: productId || null,
        status: "draft"
      });
      setPosts((current) => [post, ...current]);
      setCaption("");
      setMediaUrls([]);
      setProductId("");
      setMessage("Draft saved. Send it for review when you're ready.");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not create post.");
    } finally {
      setIsSaving(false);
    }
  };

  const confirmArchivePost = async (postId: string) => {
    if (!window.confirm("Remove this post? Shoppers won't see it any more.")) return;
    await archivePost(postId);
  };

  const publishPost = async (postId: string) => {
    setMessage("");
    setError("");
    try {
      const updated = await publishVendorPost(postId);
      setPosts((current) => current.map((post) => (post.id === updated.id ? updated : post)));
      setMessage("Sent for review.");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not publish post.");
    }
  };

  const archivePost = async (postId: string) => {
    setMessage("");
    setError("");
    try {
      const updated = await archiveVendorPost(postId);
      setPosts((current) => current.map((post) => (post.id === updated.id ? updated : post)));
      setMessage("Post removed.");
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not remove the post.");
    }
  };

  return (
    <RoleShell role="vendor">
      <WorkspacePage title="Posts" description="Share new arrivals and offers. We check each post before shoppers see it." action={<a href="#create-post" className={buttonStyles("primary", "xl:hidden")}>New post</a>}>
        <ActionMessage message={message} error={error} />
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-label="Your posts" className="min-w-0">
            {isLoading ? (
              <AppLoadingState rows={3} />
            ) : posts.length ? (
              <ul className="app-card divide-y divide-border px-4 sm:px-5">
                {posts.map((post) => (
                  <li key={post.id} className="grid grid-cols-[72px_minmax(0,1fr)] gap-4 py-4 sm:grid-cols-[96px_minmax(0,1fr)]">
                    <AppImage src={post.thumbnailUrl || post.mediaUrls[0] || post.product?.images?.[0] || "/products/product-placeholder.png"} alt="" className="aspect-square w-full !rounded-control bg-muted" />
                    <div className="min-w-0">
                      <AppStatusPill status={postState(post)} />
                      <p className="mt-2 line-clamp-3 text-sm leading-6">{post.caption}</p>
                      {post.product ? <p className="mt-1 text-sm text-muted-foreground">{post.product.title} · {formatPrice(post.product.price)}</p> : null}
                      {post.rejectionReason ? <p className="mt-1 text-sm font-medium text-destructive">{post.rejectionReason}</p> : null}
                      <div className="-ml-3 mt-2 flex flex-wrap items-center gap-1">
                        {post.status !== "archived" && (post.status !== "published" || post.moderationStatus === "rejected") ? <button type="button" onClick={() => void publishPost(post.id)} className={buttonStyles("primary", "ml-3 mr-1 !px-4")}>Send for review</button> : null}
                        {post.status === "published" && post.moderationStatus === "approved" ? <Link href={`/p/${post.id}`} className={buttonStyles("ghost", "!px-3")}>View</Link> : null}
                        {post.status !== "archived" ? <button type="button" onClick={() => void confirmArchivePost(post.id)} className={buttonStyles("ghost", "!px-3 !text-destructive")}>Remove</button> : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : error ? null : (
              <AppEmptyState icon={Newspaper} title="No posts yet" description="Write your first one and link a product, so shoppers can buy from it." />
            )}
          </section>

          <section id="create-post" className="app-card scroll-mt-20 p-5 xl:sticky xl:top-6">
            <h2 className="mb-4 text-lg font-bold">New post</h2>
            <div className="grid gap-4">
              <Field label="Caption"><textarea value={caption} onChange={(event) => setCaption(event.target.value)} className={`${fieldClass} min-h-28`} placeholder="What's new, and why will shoppers like it?" /></Field>
              <Field label="Product">
                <select value={productId} onChange={(event) => setProductId(event.target.value)} className={fieldClass}>
                  <option value="">No product</option>
                  {products.map((product) => <option key={product.id} value={product.id}>{product.title}</option>)}
                </select>
              </Field>
              <Field label="Type">
                <select value={postType} onChange={(event) => setPostType(event.target.value as VendorPostType)} className={fieldClass}>
                  {postTypes.map((type) => <option key={type} value={type}>{type.charAt(0).toUpperCase() + type.slice(1)}</option>)}
                </select>
              </Field>
              <ImageCropUpload uploadType="product_image" preset="product" label="Photo" value={mediaUrls[0]} onUploaded={(url) => setMediaUrls([url])} />
              <button type="button" onClick={createDraft} disabled={isSaving || !caption.trim()} className={buttonStyles("primary")}>{isSaving ? "Saving…" : "Save draft"}</button>
            </div>
          </section>
        </div>
      </WorkspacePage>
    </RoleShell>
  );
}

function postState(post: VendorPost) {
  if (post.status !== "published") return post.status;
  if (post.moderationStatus === "approved") return "live";
  return post.moderationStatus === "pending" ? "in review" : post.moderationStatus;
}
