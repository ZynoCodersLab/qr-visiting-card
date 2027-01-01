"use client";

import { createContext, useContext, useId } from "react";
import { cn } from "@/lib/cn";

interface FieldContextValue {
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

export function useFieldContext(): FieldContextValue | null {
  return useContext(FieldContext);
}

export interface FieldProps {
  label: React.ReactNode;
  htmlFor: string;
  description?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}

export function Field({
  label,
  htmlFor,
  description,
  error,
  required = false,
  className,
  children,
}: FieldProps) {
  const id = useId();
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [descriptionId, errorId].filter(Boolean).join(" ");
  const invalid = Boolean(error);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label
        htmlFor={htmlFor}
        className="flex items-center gap-1 text-label font-medium text-ink"
      >
        {label}
        {required ? (
          <span aria-hidden="true" className="text-danger-text">
            *
          </span>
        ) : null}
      </label>
      <FieldContext.Provider
        value={{
          describedBy: describedBy || undefined,
          invalid,
          required,
        }}
      >
        {children}
      </FieldContext.Provider>
      {description ? (
        <p id={descriptionId} className="text-helper text-ink-muted">
          {description}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-helper text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
