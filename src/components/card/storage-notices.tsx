"use client";

import { X } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { StorageWarning } from "@/lib/result";
import type { ReadOnlyReason, StoreNotice } from "@/stores/library-store";

export const CARD_NOT_FOUND_MESSAGE =
  "This card is no longer available in browser storage. Your edits stay on screen so you can download a PNG.";

export const READ_ONLY_COPY: Record<Exclude<ReadOnlyReason, null>, string> = {
  "future-index":
    "Saved library uses a newer app version. Editing is paused to protect your data.",
  "future-card":
    "A saved card uses a newer app version. Editing is paused to protect your data.",
  "future-version":
    "This data uses a newer app version. Editing is paused to protect your data.",
};

const RECOVERABLE_CODES = new Set([
  "storage-unavailable",
  "storage-quota-exceeded",
  "corrupt-entry-isolated",
  "missing-logo",
  "recovered-orphan-cards",
  "library-soft-limit",
]);

export interface StorageNoticesProps {
  warnings: StorageWarning[];
  storeNotice: StoreNotice;
  dismissedWarningCodes: string[];
  readOnly: boolean;
  readOnlyReason: ReadOnlyReason;
  externalChangePending: boolean;
  onDismiss: (code: string) => void;
  onReloadLatest: () => void | Promise<void>;
  onKeepEditing: () => void;
}

export function StorageNotices({
  warnings,
  storeNotice,
  dismissedWarningCodes,
  readOnly,
  readOnlyReason,
  externalChangePending,
  onDismiss,
  onReloadLatest,
  onKeepEditing,
}: StorageNoticesProps) {
  const visibleWarnings = warnings.filter(
    (item) =>
      RECOVERABLE_CODES.has(item.code) &&
      !dismissedWarningCodes.includes(item.code),
  );
  const showCardNotFound =
    storeNotice === "card-not-found" &&
    !dismissedWarningCodes.includes("card-not-found");

  if (
    !readOnly &&
    visibleWarnings.length === 0 &&
    !showCardNotFound &&
    !externalChangePending
  ) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3">
      {readOnly ? (
        <Alert variant="warning" role="status">
          <AlertDescription>
            {READ_ONLY_COPY[readOnlyReason ?? "future-version"]}
          </AlertDescription>
        </Alert>
      ) : null}

      {visibleWarnings.map((item) => (
        <Alert
          key={item.code}
          variant="warning"
          role="status"
          className="items-start justify-between"
        >
          <AlertDescription className="flex-1">{item.message}</AlertDescription>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Dismiss notice"
            onClick={() => onDismiss(item.code)}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </Alert>
      ))}

      {showCardNotFound ? (
        <Alert
          variant="warning"
          role="status"
          className="items-start justify-between"
        >
          <AlertDescription className="flex-1">
            {CARD_NOT_FOUND_MESSAGE}
          </AlertDescription>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Dismiss notice"
            onClick={() => onDismiss("card-not-found")}
          >
            <X className="size-4" aria-hidden="true" />
          </Button>
        </Alert>
      ) : null}

      {externalChangePending ? (
        <Alert
          variant="info"
          role="status"
          className="flex-col items-stretch gap-3"
        >
          <AlertDescription>This card changed in another tab</AlertDescription>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => {
                void onReloadLatest();
              }}
            >
              Reload latest
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onKeepEditing}
            >
              Keep editing
            </Button>
          </div>
        </Alert>
      ) : null}
    </div>
  );
}
