import Link from "next/link";
import { BrandMark } from "@/components/layout/brand-mark";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export interface AppHeaderProps {
  headingAs?: "h1" | "span";
  librarySlot?: React.ReactNode;
  privacyHref?: string;
}

export function AppHeader({
  headingAs = "span",
  librarySlot,
  privacyHref,
}: AppHeaderProps) {
  const Heading = headingAs;
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-border bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85">
      <div className="mx-auto flex h-full max-w-[1440px] items-center gap-3 px-4 lg:px-6">
        <Link
          href="/"
          prefetch={false}
          className="inline-flex items-center gap-2.5 rounded-control text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <BrandMark className="text-accent" />
          <Heading className="text-page-title text-ink">
            QR Visiting Card
          </Heading>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {librarySlot}
          {privacyHref ? (
            <Link
              href={privacyHref}
              prefetch={false}
              className="inline-flex h-[var(--control-height)] items-center rounded-control px-3 text-label font-medium text-ink-muted transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)] hover:bg-surface-elevated hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Privacy
            </Link>
          ) : null}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
