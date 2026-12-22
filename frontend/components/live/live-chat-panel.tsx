"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef } from "react";
import { Send } from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import type { LiveChatMessage } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Chat for shoppers and vendors. Colours come from the theme, so the live room shows it dark. */
export function LiveChatPanel({
  messages,
  message,
  setMessage,
  onSubmit,
  disabledText,
  loginHref,
  errorText,
  isSending = false,
  className
}: {
  messages: LiveChatMessage[];
  message: string;
  setMessage: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  /** Why chat is unavailable. Leave empty when the person can chat. */
  disabledText?: string;
  loginHref?: string;
  errorText?: string;
  isSending?: boolean;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const lastId = messages[messages.length - 1]?.id;

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [lastId]);

  return (
    <section data-tour-id="live-chat" aria-label="Live chat" className={cn("flex min-h-0 flex-col", className)}>
      <div ref={listRef} role="log" tabIndex={0} aria-label="Messages" className="min-h-0 flex-1 overflow-y-auto pr-1">
        {messages.length ? (
          <ul className="grid gap-3">
            {messages.map((entry) => (
              <li key={entry.id} className="text-sm leading-5">
                <p className="flex items-baseline gap-2">
                  <span className={cn("truncate font-semibold", entry.senderRole === "user" ? "text-foreground" : "text-gold")}>{entry.senderName}</span>
                  {entry.senderRole === "user" ? null : <span className="shrink-0 rounded bg-gold/15 px-1.5 text-xs font-semibold text-gold">{entry.senderRole === "vendor" ? "Vendor" : "Admin"}</span>}
                  <time className="ml-auto shrink-0 text-xs text-muted-foreground">{new Date(entry.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</time>
                </p>
                <p className="mt-0.5 break-words text-foreground">{entry.message}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="grid h-full min-h-32 place-items-center text-center text-sm text-muted-foreground">No messages yet. Questions and answers show up here.</p>
        )}
      </div>
      <div className="mt-3 border-t border-border pt-3">
        {disabledText ? (
          <div className="flex min-h-11 items-center justify-between gap-3 text-sm text-muted-foreground">
            {disabledText}
            {loginHref ? <Link href={loginHref} className={buttonStyles("secondary", "shrink-0")}>Log in</Link> : null}
          </div>
        ) : (
          <form onSubmit={onSubmit} className="flex gap-2">
            <input value={message} onChange={(event) => setMessage(event.target.value)} aria-label="Message" placeholder="Write a message" className="app-input min-h-11 min-w-0 flex-1 px-4 text-base sm:text-sm" />
            <button type="submit" disabled={isSending || !message.trim()} className={buttonStyles("primary", "w-11 shrink-0 !px-0")} aria-label="Send message">
              <Send className="h-4 w-4" aria-hidden />
            </button>
          </form>
        )}
        {errorText ? <p role="alert" className="mt-2 text-sm font-medium text-destructive">{errorText}</p> : null}
      </div>
    </section>
  );
}
