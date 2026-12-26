"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Moon, Sun, UserRound } from "lucide-react";
import { PageHeading, ShopperShell } from "@/components/layout/shopper-shell";
import { useTheme } from "@/components/theme/theme-provider";
import { ReplayTutorialButton } from "@/components/tutorial/ReplayTutorialButton";
import { AppEmptyState, AppLoadingState } from "@/components/ui/app-primitives";
import { buttonStyles } from "@/components/ui/button";
import { ImageCropUpload } from "@/components/uploads/image-crop-upload";
import { updateUserAvatar } from "@/lib/api";
import { useExpoStore } from "@/lib/cart-store";
import { cn } from "@/lib/utils";

const themes = [["light", "Light", Sun], ["dark", "Dark", Moon]] as const;

export function SettingsScreen() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const currentUser = useExpoStore((state) => state.currentUser);
  const setCurrentUser = useExpoStore((state) => state.setCurrentUser);
  const authToken = useExpoStore((state) => state.authToken);
  const currentVendor = useExpoStore((state) => state.currentVendor);
  const logout = useExpoStore((state) => state.logout);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <ShopperShell back={{ href: "/profile", label: "Profile" }} className="!max-w-3xl">
      <PageHeading title="Settings" />
      {!mounted ? (
        <AppLoadingState />
      ) : (
        <div className="grid gap-5">
          <section className="app-card p-5 sm:p-6">
            <h2 className="text-lg font-bold">Appearance</h2>
            <p className="mt-1 text-sm text-muted-foreground">Saved on this device.</p>
            <div role="group" aria-label="Theme" className="mt-4 grid max-w-sm grid-cols-2 gap-1 rounded-control border border-border bg-muted p-1">
              {themes.map(([value, label, Icon]) => (
                <button key={value} type="button" onClick={() => setTheme(value)} aria-pressed={theme === value} className={cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-[9px] text-sm font-semibold", theme === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                  <Icon className="h-4 w-4" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </section>

          {currentUser ? (
            <>
              <section className="app-card p-5 sm:p-6">
                <h2 className="text-lg font-bold">Your details</h2>
                <dl className="mt-3 divide-y divide-border text-sm">
                  {[["Name", currentUser.name], ["Email", currentUser.email.endsWith(".local") ? "Not added" : currentUser.email], ["Phone", currentUser.phone || "Not added"], ["Account type", currentUser.role === "user" ? "Shopper" : currentUser.role === "vendor" ? "Vendor" : "Admin"]].map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4 py-3"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words text-right font-semibold">{value}</dd></div>
                  ))}
                </dl>
              </section>
              <section className="app-card p-5 sm:p-6">
                <h2 className="mb-4 text-lg font-bold">Profile picture</h2>
                <ImageCropUpload
                  uploadType="profile_picture"
                  preset="profile"
                  value={currentUser.avatar}
                  label="Choose a picture"
                  onUploaded={async (url) => {
                    const updatedUser = await updateUserAvatar(url);
                    setCurrentUser(updatedUser, authToken, currentVendor);
                  }}
                />
              </section>
              <div className="flex flex-wrap gap-2">
                {currentUser.role === "user" ? null : <ReplayTutorialButton />}
                <button type="button" onClick={() => { logout(); router.push("/login"); }} className={buttonStyles("danger")}>Log out</button>
              </div>
            </>
          ) : (
            <AppEmptyState compact icon={UserRound} title="You're not logged in" description="Log in to see and change your details." actionHref="/login?next=/settings" actionLabel="Log in" />
          )}
        </div>
      )}
    </ShopperShell>
  );
}
