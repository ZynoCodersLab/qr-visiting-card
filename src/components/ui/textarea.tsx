"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/cn";
import { useFieldContext } from "@/components/ui/field";

export interface TextareaProps extends React.ComponentPropsWithoutRef<"textarea"> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    { className, invalid, "aria-describedby": describedBy, ...props },
    ref,
  ) {
    const field = useFieldContext();
    const isInvalid = invalid ?? field?.invalid ?? false;
    const isRequired = props.required ?? field?.required ?? false;
    const mergedDescribedBy =
      [describedBy, field?.describedBy].filter(Boolean).join(" ") || undefined;

    return (
      <textarea
        ref={ref}
        className={cn(
          "min-h-[96px] w-full resize-y rounded-control border bg-surface px-3 py-2 text-body text-ink transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)] placeholder:text-ink-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50",
          isInvalid ? "border-border-invalid" : "border-border-control",
          className,
        )}
        aria-invalid={isInvalid || undefined}
        aria-describedby={mergedDescribedBy}
        required={isRequired}
        {...props}
      />
    );
  },
);
