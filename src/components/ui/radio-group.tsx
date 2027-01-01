"use client";

import { createContext, forwardRef, useContext } from "react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { cn } from "@/lib/cn";
import { useFieldContext } from "@/components/ui/field";

export type RadioGroupVariant = "default" | "segmented";

const RadioVariantContext = createContext<RadioGroupVariant>("default");

export interface RadioGroupProps extends React.ComponentPropsWithoutRef<
  typeof RadioGroupPrimitive.Root
> {
  variant?: RadioGroupVariant;
}

export const RadioGroup = forwardRef<
  React.ComponentRef<typeof RadioGroupPrimitive.Root>,
  RadioGroupProps
>(function RadioGroup({ className, variant = "default", ...props }, ref) {
  return (
    <RadioVariantContext.Provider value={variant}>
      <RadioGroupPrimitive.Root
        ref={ref}
        className={cn(
          variant === "segmented"
            ? "inline-grid auto-cols-fr grid-flow-col gap-1 rounded-control bg-surface-elevated p-1"
            : "flex flex-col gap-2",
          className,
        )}
        {...props}
      />
    </RadioVariantContext.Provider>
  );
});

export const RadioGroupItem = forwardRef<
  React.ComponentRef<typeof RadioGroupPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof RadioGroupPrimitive.Item>
>(function RadioGroupItem(
  {
    className,
    children,
    "aria-describedby": describedBy,
    "aria-invalid": ariaInvalid,
    "aria-required": ariaRequired,
    ...props
  },
  ref,
) {
  const variant = useContext(RadioVariantContext);
  const field = useFieldContext();
  const mergedDescribedBy =
    [describedBy, field?.describedBy].filter(Boolean).join(" ") || undefined;
  const isInvalid = ariaInvalid ?? (field?.invalid || undefined);
  const isRequired = ariaRequired ?? (field?.required || undefined);

  if (variant === "segmented") {
    return (
      <RadioGroupPrimitive.Item
        ref={ref}
        className={cn(
          "inline-flex h-[var(--control-height)] items-center justify-center gap-2 rounded-[calc(var(--radius-control)-0.25rem)] px-3 text-label font-medium text-ink-muted transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-surface data-[state=checked]:text-ink data-[state=checked]:shadow-card",
          className,
        )}
        aria-invalid={isInvalid}
        aria-describedby={mergedDescribedBy}
        aria-required={isRequired}
        {...props}
      >
        {children}
      </RadioGroupPrimitive.Item>
    );
  }

  return (
    <RadioGroupPrimitive.Item
      ref={ref}
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded-pill border border-border-control bg-surface transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-accent",
        className,
      )}
      aria-invalid={isInvalid}
      aria-describedby={mergedDescribedBy}
      aria-required={isRequired}
      {...props}
    >
      <RadioGroupPrimitive.Indicator className="block size-2.5 rounded-pill bg-accent" />
      {children}
    </RadioGroupPrimitive.Item>
  );
});
