import { BrandMark } from "@/components/layout/brand-mark";
import { WorkspaceShell } from "@/components/layout/workspace-shell";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function Home() {
  return (
    <WorkspaceShell
      headingAs="h1"
      editorSlot={
        <Card>
          <CardHeader>
            <CardTitle>Card editor</CardTitle>
            <CardDescription>
              Contact details, presets, and branding controls will appear here
              in the next step.
            </CardDescription>
          </CardHeader>
        </Card>
      }
      previewSlot={
        <figure className="flex flex-col gap-3">
          <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-section-title text-ink-muted">
              Live card preview
            </span>
            <span className="font-mono text-mono tabular-nums text-ink-muted">
              US 3.5 x 2 in (88.9 x 50.8 mm)
            </span>
          </figcaption>
          <div className="flex aspect-1.75/1 w-full max-w-140 items-center justify-center rounded-card border border-card-ring bg-surface shadow-preview">
            <BrandMark className="size-10 text-ink-subtle" />
          </div>
        </figure>
      }
    />
  );
}
