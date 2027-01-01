import { AppFooter } from "@/components/layout/app-footer";
import { AppHeader } from "@/components/layout/app-header";
import { SkipLink } from "@/components/layout/skip-link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export type WorkspaceTab = "edit" | "preview";

export interface WorkspaceShellProps {
  editorSlot: React.ReactNode;
  previewSlot: React.ReactNode;
  exportBarSlot?: React.ReactNode;
  headingAs?: "h1" | "span";
  librarySlot?: React.ReactNode;
  privacyHref?: string;
  tab?: WorkspaceTab;
  onTabChange?: (tab: WorkspaceTab) => void;
}

export function WorkspaceShell({
  editorSlot,
  previewSlot,
  exportBarSlot,
  headingAs = "span",
  librarySlot,
  privacyHref,
  tab,
  onTabChange,
}: WorkspaceShellProps) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <SkipLink />
      <AppHeader
        headingAs={headingAs}
        librarySlot={librarySlot}
        privacyHref={privacyHref}
      />
      <main
        id="main-content"
        tabIndex={-1}
        className="flex flex-1 flex-col focus:outline-none"
      >
        <Tabs
          {...(tab !== undefined ? { value: tab } : { defaultValue: "edit" })}
          onValueChange={(value) => onTabChange?.(value as WorkspaceTab)}
          activationMode="automatic"
          className="flex flex-1 flex-col"
        >
          <div className="mx-auto w-full max-w-360 px-4 pt-4 lg:hidden">
            <TabsList
              variant="segmented"
              aria-label="Workspace view"
              className="grid w-full grid-cols-2"
            >
              <TabsTrigger value="edit">Edit</TabsTrigger>
              <TabsTrigger value="preview">Preview</TabsTrigger>
            </TabsList>
          </div>
          <div className="mx-auto grid w-full max-w-360 flex-1 gap-6 px-4 py-6 lg:grid-cols-[440px_minmax(0,1fr)] lg:items-start lg:px-6">
            <div className="contents min-w-0 lg:block">
              <TabsContent
                value="edit"
                forceMount
                className="mt-0 data-[state=inactive]:hidden lg:data-[state=inactive]:block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {editorSlot}
              </TabsContent>
            </div>
            <div className="contents lg:sticky lg:top-20 lg:block lg:self-start">
              <TabsContent
                value="preview"
                forceMount
                className="mt-0 data-[state=inactive]:hidden lg:data-[state=inactive]:block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <div className="bg-dot-grid flex min-h-80 items-center justify-center rounded-card border border-border p-4 shadow-card lg:min-h-[calc(100dvh-128px)] lg:p-6">
                  <div className="w-full max-w-140">{previewSlot}</div>
                </div>
              </TabsContent>
              {exportBarSlot ? (
                <div className="sticky bottom-0 z-20 -mx-4 mt-4 border-t border-border bg-surface/95 px-4 pt-3 backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:mx-0 lg:mt-4 lg:rounded-card lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
                  {exportBarSlot}
                </div>
              ) : null}
            </div>
          </div>
        </Tabs>
      </main>
      <AppFooter privacyHref={privacyHref} />
    </div>
  );
}
