"use client";

import { X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import type { CSSProperties } from "react";
import { buttonStyles } from "@/components/ui/button";
import type { TutorialStep } from "@/lib/tutorial/types";

type Rect = { top: number; left: number; width: number; height: number } | null;

export function TutorialOverlay({
  step,
  rect,
  current,
  total,
  canGoBack,
  onNext,
  onBack,
  onSkip
}: {
  step: TutorialStep;
  rect: Rect;
  current: number;
  total: number;
  canGoBack: boolean;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const padding = 14;
  const top = Math.max(0, (rect?.top ?? 0) - padding);
  const left = Math.max(0, (rect?.left ?? 0) - padding);
  const width = Math.max(0, (rect?.width ?? 0) + padding * 2);
  const height = Math.max(0, (rect?.height ?? 0) + padding * 2);
  const hasTarget = Boolean(rect);
  const tooltipStyle = getTooltipStyle(rect);
  const isFinal = current === total - 1;

  return (
    <div data-tour-ui="true" className="fixed inset-0 z-[9998]" role="dialog" aria-modal="true" aria-label="Quick guide">
      {hasTarget ? (
        <>
          <Block style={{ left: 0, top: 0, width: "100%", height: top }} />
          <Block style={{ left: 0, top, width: left, height }} />
          <Block style={{ left: left + width, top, width: `calc(100% - ${left + width}px)`, height }} />
          <Block style={{ left: 0, top: top + height, width: "100%", height: `calc(100% - ${top + height}px)` }} />
          <motion.div
            aria-hidden="true"
            className="pointer-events-none fixed rounded-card border-[3px] border-primary"
            initial={reduceMotion ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1, left, top, width, height }}
            transition={{ duration: 0.24 }}
          />
        </>
      ) : (
        <Block style={{ inset: 0 }} />
      )}

      {/* Remount when the target appears: framer-motion keeps the old position otherwise. */}
      <motion.section
        key={hasTarget ? step.id : "centered"}
        className="fixed z-[10002] rounded-card border border-border bg-popover p-5 text-popover-foreground shadow-strong"
        style={tooltipStyle}
        initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
      >
        <button
          type="button"
          onClick={onSkip}
          className="app-icon-button absolute right-2 top-2"
          aria-label="Skip tutorial"
        >
          <X className="h-4 w-4" />
        </button>
        <h2 className="pr-10 text-xl font-bold">{step.title}</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{step.description}</p>
        <p className="mt-4 text-sm font-semibold text-muted-foreground">
          {current + 1} of {total}
          {step.action === "click" ? " · tap the highlighted button" : null}
        </p>
        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={!canGoBack}
            className={buttonStyles("secondary")}
          >
            Back
          </button>
          <div className="flex gap-2">
            <button type="button" onClick={onSkip} className={buttonStyles("ghost", "px-3")}>
              Skip
            </button>
            <button
              type="button"
              onClick={onNext}
              className={buttonStyles("primary")}
            >
              {isFinal ? "Got it" : "Next"}
            </button>
          </div>
        </div>
      </motion.section>
    </div>
  );
}

function Block({ style }: { style: CSSProperties }) {
  return <div className="fixed bg-black/70" style={style} />;
}

function getTooltipStyle(rect: Rect): CSSProperties {
  const viewportWidth = Math.round(window.visualViewport?.width ?? window.innerWidth);
  const viewportHeight = Math.round(window.visualViewport?.height ?? window.innerHeight);
  if (!rect) {
    return { inset: 0, margin: "auto", height: "fit-content", width: "min(390px, calc(100dvw - 24px))" };
  }

  const width = Math.min(viewportWidth - 24, 390);
  const gap = 18;
  const below = rect.top + rect.height + gap;
  const above = rect.top - gap;
  const left = Math.min(Math.max(12, rect.left + rect.width / 2 - width / 2), viewportWidth - width - 12);

  if (viewportWidth < 640) {
    if (rect.top > viewportHeight * 0.46) {
      return { left: 12, right: 12, top: 14, width: "auto", maxWidth: "calc(100dvw - 24px)" };
    }
    return { left: 12, right: 12, bottom: 14, width: "auto", maxWidth: "calc(100dvw - 24px)" };
  }
  if (below + 280 < viewportHeight) {
    return { left, top: below, width };
  }
  return { left, top: Math.max(16, above - 280), width };
}
