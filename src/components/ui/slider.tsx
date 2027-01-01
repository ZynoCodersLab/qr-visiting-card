"use client";

import { forwardRef } from "react";
import { Slider as SliderPrimitive } from "radix-ui";
import { cn } from "@/lib/cn";
import { useFieldContext } from "@/components/ui/field";

export interface SliderProps extends React.ComponentPropsWithoutRef<
  typeof SliderPrimitive.Root
> {
  thumbLabel?: string;
}

export const Slider = forwardRef<
  React.ComponentRef<typeof SliderPrimitive.Root>,
  SliderProps
>(function Slider(
  {
    className,
    id,
    value,
    defaultValue,
    thumbLabel,
    "aria-label": ariaLabel,
    "aria-describedby": describedBy,
    "aria-invalid": ariaInvalid,
    ...props
  },
  ref,
) {
  const field = useFieldContext();
  const mergedDescribedBy =
    [describedBy, field?.describedBy].filter(Boolean).join(" ") || undefined;
  const isInvalid = ariaInvalid ?? (field?.invalid || undefined);
  // Radix accepts array values; scalar defaults render a single thumb.
  const values = Array.isArray(value)
    ? value
    : Array.isArray(defaultValue)
      ? defaultValue
      : [defaultValue ?? 0];

  return (
    <SliderPrimitive.Root
      ref={ref}
      value={value}
      defaultValue={defaultValue}
      className={cn(
        "relative flex w-full touch-none select-none items-center py-2 data-[disabled]:opacity-50",
        className,
      )}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-pill bg-border-control">
        <SliderPrimitive.Range className="absolute h-full bg-accent" />
      </SliderPrimitive.Track>
      {values.map((_, index) => (
        <SliderPrimitive.Thumb
          key={index}
          id={index === 0 ? id : undefined}
          className="relative block size-5 rounded-pill border-2 border-accent bg-surface shadow-sm transition-shadow duration-[var(--duration-fast)] ease-[var(--ease-standard)] before:absolute before:-inset-3 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed"
          aria-label={thumbLabel ?? ariaLabel}
          aria-describedby={mergedDescribedBy}
          aria-invalid={isInvalid}
        />
      ))}
    </SliderPrimitive.Root>
  );
});
