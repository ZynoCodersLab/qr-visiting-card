"use client";

import { forwardRef } from "react";
import { Switch as SwitchPrimitive } from "radix-ui";
import { cn } from "@/lib/cn";

export const Switch = forwardRef<
  React.ComponentRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(function Switch({ className, ...props }, ref) {
  return (
    <span className={cn("inline-flex min-h-11 items-center", className)}>
      <SwitchPrimitive.Root
        ref={ref}
        className="peer relative inline-flex h-6 w-11 shrink-0 items-center rounded-pill border border-border-control bg-surface transition-colors duration-[var(--duration-normal)] ease-[var(--ease-standard)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-accent data-[state=checked]:bg-accent"
        {...props}
      >
        <SwitchPrimitive.Thumb className="pointer-events-none block size-[18px] translate-x-[3px] rounded-pill bg-ink shadow-sm transition-transform duration-[var(--duration-normal)] ease-[var(--ease-standard)] data-[state=checked]:translate-x-[23px] data-[state=checked]:bg-accent-ink" />
      </SwitchPrimitive.Root>
    </span>
  );
});
