"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export interface ExportBarProps {
  hasHydrated: boolean;
  isExporting: boolean;
  readOnly: boolean;
  exportError: string | null;
  onDownload: () => void;
  onReset: () => void | Promise<void>;
}

export function ExportBar({
  hasHydrated,
  isExporting,
  readOnly,
  exportError,
  onDownload,
  onReset,
}: ExportBarProps) {
  return (
    <div className="flex flex-col gap-2">
      {exportError ? (
        <p role="alert" className="text-helper text-danger-text">
          {exportError}
        </p>
      ) : null}
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="primary"
          className="flex-1"
          disabled={!hasHydrated || isExporting}
          aria-busy={isExporting || undefined}
          onClick={onDownload}
        >
          {isExporting ? "Exporting..." : "Download PNG"}
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              disabled={!hasHydrated || readOnly}
            >
              Reset
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Reset this card?</AlertDialogTitle>
              <AlertDialogDescription>
                This clears all contact details and restores the default
                settings for this card.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="danger"
                onClick={() => {
                  void onReset();
                }}
              >
                Reset card
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
