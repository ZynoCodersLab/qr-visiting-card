import { forwardRef } from "react";
import { cn } from "@/lib/cn";

export type AlertVariant = "info" | "warning" | "danger" | "success";

const variants: Record<AlertVariant, string> = {
  info: "border-border bg-accent-subtle text-accent-subtle-ink",
  warning: "border-warning-ink/30 bg-warning-bg text-warning-ink",
  danger: "border-danger-ink/30 bg-danger-bg text-danger-ink",
  success: "border-success-ink/30 bg-success-bg text-success-ink",
};

export interface AlertProps extends React.ComponentPropsWithoutRef<"div"> {
  variant?: AlertVariant;
}

export const Alert = forwardRef<HTMLDivElement, AlertProps>(function Alert(
  { className, variant = "info", role, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      role={role ?? (variant === "danger" ? "alert" : "status")}
      className={cn(
        "flex w-full items-start gap-3 rounded-card border px-3.5 py-3 text-label",
        variants[variant],
        className,
      )}
      {...props}
    />
  );
});

export const AlertTitle = forwardRef<
  HTMLHeadingElement,
  React.ComponentPropsWithoutRef<"h3">
>(function AlertTitle({ className, ...props }, ref) {
  return (
    <h3
      ref={ref}
      className={cn("text-label font-semibold", className)}
      {...props}
    />
  );
});

export const AlertDescription = forwardRef<
  HTMLParagraphElement,
  React.ComponentPropsWithoutRef<"p">
>(function AlertDescription({ className, ...props }, ref) {
  return (
    <p
      ref={ref}
      className={cn("text-helper leading-relaxed", className)}
      {...props}
    />
  );
});
