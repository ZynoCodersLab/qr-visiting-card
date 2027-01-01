import { forwardRef } from "react";
import { cn } from "@/lib/cn";

export type BadgeVariant =
  "neutral" | "accent" | "warning" | "danger" | "success";

const variants: Record<BadgeVariant, string> = {
  neutral: "bg-surface-elevated text-ink-muted",
  accent: "bg-accent-subtle text-accent-subtle-ink",
  warning: "bg-warning-bg text-warning-ink",
  danger: "bg-danger-bg text-danger-ink",
  success: "bg-success-bg text-success-ink",
};

export interface BadgeProps extends React.ComponentPropsWithoutRef<"span"> {
  variant?: BadgeVariant;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(function Badge(
  { className, variant = "neutral", ...props },
  ref,
) {
  return (
    <span
      ref={ref}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-badge",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
});
