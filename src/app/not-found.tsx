import Link from "next/link";
import { AppFooter } from "@/components/layout/app-footer";
import { AppHeader } from "@/components/layout/app-header";
import { SkipLink } from "@/components/layout/skip-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SkipLink />
      <AppHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 items-center justify-center px-4 py-16 focus:outline-none lg:px-6"
      >
        <div className="flex w-full max-w-md flex-col items-start gap-4 rounded-card border border-border bg-surface p-6 shadow-card sm:p-8">
          <Badge variant="neutral">404</Badge>
          <h1 className="text-page-title-lg text-ink">Page not found</h1>
          <p className="text-body text-ink-muted">
            The page you are looking for does not exist.
          </p>
          <Button asChild className="mt-2">
            <Link href="/" prefetch={false}>
              Go to the home page
            </Link>
          </Button>
        </div>
      </main>
      <AppFooter />
    </div>
  );
}
