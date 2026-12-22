"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Newspaper } from "lucide-react";
import { RoleShell, WorkspacePage } from "@/components/layout/role-shell";
import { AppImage } from "@/components/ui/app-image";
import { AppEmptyState, AppLoadingState, AppStatusPill } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ActionMessage, fieldClass } from "@/components/ui/workspace";
import { approveAdminPost, featureAdminPost, getAdminFeedPosts, promoteAdminPost, rejectAdminPost } from "@/lib/api";
import type { VendorPost } from "@/lib/types";

export default function AdminFeedPage() {
  const [posts, setPosts] = useState<VendorPost[]>([]);
  const [moderationStatus, setModerationStatus] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadPosts = async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await getAdminFeedPosts({ moderationStatus });
      setPosts(response);
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not load feed posts.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadPosts();
  }, [moderationStatus]);

  const updatePost = (updated: VendorPost) => {
    setPosts((current) => current.map((post) => (post.id === updated.id ? updated : post)));
  };

  const runAction = async (label: string, action: () => Promise<VendorPost>) => {
    setMessage("");
    setError("");
    try {
      updatePost(await action());
      setMessage(label);
    } catch (errorValue) {
      setError(errorValue instanceof Error ? errorValue.message : "Could not update post.");
    }
  };

  const rejectPost = (postId: string) => {
    const reason = window.prompt("Why are you rejecting this? The vendor will see your message.");
    if (reason === null) return;
    const normalizedReason = reason.trim();
    if (!normalizedReason) {
      setError("Write a reason so the vendor knows what to fix.");
      return;
    }
    void runAction("Post rejected.", () => rejectAdminPost(postId, normalizedReason));
  };

  return (
    <RoleShell role="admin">
      <WorkspacePage
        title="Posts"
        description="Shoppers only see posts you've approved."
        action={<select value={moderationStatus} onChange={(event) => setModerationStatus(event.target.value)} aria-label="Filter by status" className={`${fieldClass} !w-auto`}>
          <option value="all">All</option>
          <option value="pending">To review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>}
      >
        <ActionMessage message={message} error={error} />
        {isLoading ? (
          <AppLoadingState rows={3} />
        ) : posts.length ? (
          <ul className="app-card divide-y divide-border px-4 sm:px-5">
            {posts.map((post) => {
              const isApproved = post.moderationStatus === "approved";
              return (
                <li key={post.id} className="grid grid-cols-[72px_minmax(0,1fr)] gap-4 py-4 sm:grid-cols-[112px_minmax(0,1fr)]">
                  <AppImage src={post.thumbnailUrl || post.mediaUrls[0] || post.product?.images?.[0] || "/products/product-placeholder.png"} alt="" className="aspect-square w-full !rounded-control bg-muted" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-semibold">{post.vendor?.displayName || "Vendor"}</h2>
                      <div className="flex flex-wrap gap-1.5">
                        <AppStatusPill status={post.status === "published" ? post.moderationStatus : post.status} />
                        {post.isFeatured ? <AppStatusPill status="featured" /> : null}
                        {post.isPromoted ? <AppStatusPill status="promoted" /> : null}
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-3 text-sm leading-6">{post.caption}</p>
                    {post.product ? <p className="mt-1 text-sm text-muted-foreground">{post.product.title}</p> : null}
                    {post.rejectionReason ? <p className="mt-1 text-sm font-medium text-destructive">{post.rejectionReason}</p> : null}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {isApproved || post.status !== "published" ? null : <button type="button" onClick={() => void runAction("Post approved.", () => approveAdminPost(post.id))} className={buttonStyles("primary", "!px-4")}>Approve</button>}
                      {isApproved ? (
                        <>
                          <button type="button" onClick={() => void runAction(post.isFeatured ? "Post is no longer featured." : "Post featured.", () => featureAdminPost(post.id, !post.isFeatured))} className={buttonStyles("secondary", "!px-4")}>{post.isFeatured ? "Stop featuring" : "Feature"}</button>
                          <button type="button" onClick={() => void runAction(post.isPromoted ? "Post is no longer promoted." : "Post promoted.", () => promoteAdminPost(post.id, !post.isPromoted))} className={buttonStyles("secondary", "!px-4")}>{post.isPromoted ? "Stop promoting" : "Promote"}</button>
                          <Link href={`/p/${post.id}`} className={buttonStyles("ghost", "!px-3")}>View</Link>
                        </>
                      ) : null}
                      {post.moderationStatus === "rejected" || post.status !== "published" ? null : <button type="button" onClick={() => rejectPost(post.id)} className={buttonStyles("ghost", "!px-3 !text-destructive")}>Reject</button>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : error ? null : (
          <AppEmptyState icon={Newspaper} title={moderationStatus === "all" ? "No posts yet" : "None with this status"} />
        )}
      </WorkspacePage>
    </RoleShell>
  );
}
