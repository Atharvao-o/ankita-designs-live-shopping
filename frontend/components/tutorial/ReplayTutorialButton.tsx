"use client";

import { RotateCcw, ToggleLeft, ToggleRight } from "lucide-react";
import { useState } from "react";
import { buttonStyles } from "@/components/ui/button";
import { useTutorial } from "@/hooks/useTutorial";
import { useExpoStore } from "@/lib/cart-store";

export function ReplayTutorialButton({ className = "" }: { className?: string }) {
  const currentUser = useExpoStore((state) => state.currentUser);
  const { startTutorial } = useTutorial();
  if (!currentUser) return null;
  return (
    <button
      type="button"
      onClick={() => startTutorial(currentUser.role, { manual: true })}
      className={buttonStyles("secondary", className || "gap-2")}
    >
      <RotateCcw className="h-4 w-4" />
      Replay guide
    </button>
  );
}

export function TutorialAdminControls() {
  const currentUser = useExpoStore((state) => state.currentUser);
  const { enabled, setEnabled, startTutorial, resetDeviceState, forceNextRefresh } = useTutorial();
  const [busy, setBusy] = useState(false);
  if (currentUser?.role !== "admin") return null;

  const toggle = async () => {
    setBusy(true);
    try {
      await setEnabled(!enabled);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={enabled} className={buttonStyles("secondary", "gap-2")}>
        {enabled ? <ToggleRight className="h-5 w-5 text-success" aria-hidden /> : <ToggleLeft className="h-5 w-5" aria-hidden />}
        First-visit guides {enabled ? "on" : "off"}
      </button>
      <button type="button" onClick={() => startTutorial("admin", { manual: true })} className={buttonStyles("secondary")}>Replay guide</button>
      <button type="button" onClick={resetDeviceState} className={buttonStyles("ghost")}>Reset on this device</button>
      <button type="button" onClick={forceNextRefresh} className={buttonStyles("ghost")}>Show after refresh</button>
    </div>
  );
}
