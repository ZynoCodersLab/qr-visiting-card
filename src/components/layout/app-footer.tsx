import Link from "next/link";

export interface AppFooterProps {
  privacyHref?: string;
}

export function AppFooter({ privacyHref }: AppFooterProps) {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-4 py-4 text-helper text-ink-muted sm:flex-row lg:px-6">
        <p>
          Runs in your browser with zero external requests after page load. Your
          details stay on this device.
        </p>
        {privacyHref ? (
          <Link
            href={privacyHref}
            prefetch={false}
            className="rounded-control text-label font-medium text-accent underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Privacy
          </Link>
        ) : null}
      </div>
    </footer>
  );
}
