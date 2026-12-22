import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export function buttonStyles(variant: ButtonVariant = "primary", className?: string) {
  return cn(
    "app-press inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-control px-5 py-2.5 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground aria-disabled:pointer-events-none",
    variant === "primary" && "border border-transparent bg-primary text-primary-foreground hover:bg-[var(--primary-hover)]",
    variant === "secondary" && "border border-border bg-card text-foreground hover:border-primary hover:bg-secondary hover:text-secondary-foreground",
    variant === "ghost" && "text-muted-foreground hover:bg-muted hover:text-foreground",
    variant === "danger" && "border border-destructive/50 bg-destructive/10 text-destructive hover:bg-destructive/20",
    className
  );
}
