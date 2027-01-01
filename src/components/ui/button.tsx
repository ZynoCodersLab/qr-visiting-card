"use client";

import { forwardRef } from "react";
import { Slot } from "radix-ui";
import { cn } from "@/lib/cn";

export type ButtonVariant =
  "primary" | "secondary" | "accent" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-ink hover:bg-primary-hover",
  secondary:
    "border border-border-control bg-surface text-ink hover:bg-surface-elevated",
  accent: "bg-accent text-accent-ink hover:bg-accent-hover",
  ghost: "text-ink-muted hover:bg-surface-elevated hover:text-ink",
  danger: "bg-danger text-white hover:bg-danger-hover",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-[calc(var(--control-height)-0.25rem)] px-3 text-label",
  md: "h-[var(--control-height)] px-4 text-label",
  lg: "h-[calc(var(--control-height)+0.25rem)] px-5 text-body",
  icon: "size-[var(--control-height)] shrink-0",
};

export interface ButtonProps extends React.ComponentPropsWithoutRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant = "primary",
      size = "md",
      asChild = false,
      type,
      ...props
    },
    ref,
  ) {
    const Component = asChild ? Slot.Root : "button";
    return (
      <Component
        ref={ref}
        type={asChild ? undefined : (type ?? "button")}
        className={cn(
          "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50",
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      />
    );
  },
);
