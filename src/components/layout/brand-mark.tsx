import { cn } from "@/lib/cn";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      width="28"
      height="28"
      fill="none"
      aria-hidden="true"
      className={cn("size-7 shrink-0", className)}
    >
      <rect
        x="2.25"
        y="6.25"
        width="23.5"
        height="15.5"
        rx="4"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <rect
        x="6.5"
        y="10"
        width="6.25"
        height="6.25"
        rx="1.3"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <rect x="9" y="12.5" width="1.4" height="1.4" fill="currentColor" />
      <rect
        x="15.25"
        y="10.25"
        width="5"
        height="1.8"
        rx="0.9"
        fill="currentColor"
      />
      <rect
        x="6.75"
        y="17.75"
        width="4.5"
        height="1.8"
        rx="0.9"
        fill="currentColor"
      />
      <rect
        x="13.75"
        y="17.5"
        width="1.8"
        height="4"
        rx="0.9"
        fill="currentColor"
      />
      <rect
        x="17.75"
        y="19.5"
        width="3"
        height="1.8"
        rx="0.9"
        fill="currentColor"
      />
    </svg>
  );
}
