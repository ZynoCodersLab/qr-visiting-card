import { createStore } from "zustand/vanilla";
import {
  CARD_KEY_PREFIX,
  type CardRecord,
  type LibraryIndex,
} from "@/lib/schema";
import type { StorageWarning } from "@/lib/result";
import {
  createLibraryStorage,
  type CardPatch,
  type HydratedLibrary,
  type LibraryError,
  type LibraryStorage,
} from "@/lib/storage/library-storage";
import type { LibraryChangeEvent } from "@/lib/storage/card-store";

export type SaveStatus =
  "loading" | "saving" | "saved" | "memory" | "quota" | "unsaved" | "read-only";

export type ReadOnlyReason =
  "future-index" | "future-card" | "future-version" | null;

export type StoreNotice = "card-not-found" | null;

export interface SaveOptions {
  onValidationError?: (fields: Record<string, string[]>) => void;
}

export interface LibraryStoreState {
  index: LibraryIndex | null;
  activeCardId: string | null;
  activeCard: CardRecord | null;
  hasHydrated: boolean;
  saveStatus: SaveStatus;
  warnings: StorageWarning[];
  storeNotice: StoreNotice;
  readOnly: boolean;
  readOnlyReason: ReadOnlyReason;
  externalChangePending: boolean;
  isExporting: boolean;
  exportError: string | null;
  dismissedWarningCodes: string[];
  mutationEpoch: number;
  hydrate: () => Promise<void>;
  scheduleSave: (patch: CardPatch, options?: SaveOptions) => void;
  flushSave: () => Promise<void>;
  resetActiveCard: () => Promise<CardRecord | null>;
  reloadExternal: () => Promise<CardRecord | null>;
  subscribeExternal: () => () => void;
  cancelPendingSave: () => void;
  dismissNotice: (code: string) => void;
  clearExternalChange: () => void;
  setExporting: (isExporting: boolean) => void;
  setExportError: (message: string | null) => void;
}

export interface CreateLibraryStoreDeps {
  storage?: () => LibraryStorage;
  debounceMs?: number;
}

const QUOTA_WARNING: StorageWarning = {
  code: "storage-quota-exceeded",
  message: "Browser storage is full. Earlier saved data was kept.",
};

const HYDRATE_FAILED_WARNING: StorageWarning = {
  code: "storage-unavailable",
  message:
    "Saved data could not be loaded. Your edits stay on screen so you can download a PNG.",
};

function hydrateFailureWarnings(
  errorCode: LibraryError,
  incoming: StorageWarning[],
): StorageWarning[] {
  if (errorCode === "future_schema_version" || incoming.length > 0) {
    return incoming;
  }
  return [HYDRATE_FAILED_WARNING];
}

function mergeWarnings(
  existing: StorageWarning[],
  incoming: StorageWarning[],
): StorageWarning[] {
  if (incoming.length === 0) {
    return existing;
  }
  const byCode = new Map(existing.map((item) => [item.code, item]));
  for (const item of incoming) {
    byCode.set(item.code, item);
  }
  return [...byCode.values()];
}

function clearReEmitted(
  dismissed: string[],
  incoming: StorageWarning[],
): string[] {
  if (dismissed.length === 0 || incoming.length === 0) {
    return dismissed;
  }
  const emitted = new Set<string>(incoming.map((item) => item.code));
  const next = dismissed.filter((code) => !emitted.has(code));
  return next.length === dismissed.length ? dismissed : next;
}

function withQuotaWarning(warnings: StorageWarning[]): StorageWarning[] {
  if (warnings.some((item) => item.code === "storage-quota-exceeded")) {
    return warnings;
  }
  return [...warnings, QUOTA_WARNING];
}

function isStorageUnavailable(
  warnings: StorageWarning[],
  errorCode?: LibraryError,
): boolean {
  return (
    errorCode === "storage_unavailable" ||
    warnings.some((item) => item.code === "storage-unavailable")
  );
}

export function createLibraryStore(deps: CreateLibraryStoreDeps = {}) {
  const debounceMs = deps.debounceMs ?? 300;
  let storageInstance: LibraryStorage | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingSave: {
    patch: CardPatch;
    options?: SaveOptions;
    epoch: number;
  } | null = null;
  let hydrateInFlight: Promise<void> | null = null;

  function getStorage(): LibraryStorage {
    if (storageInstance === null) {
      storageInstance = deps.storage ? deps.storage() : createLibraryStorage();
    }
    return storageInstance;
  }

  function clearSaveTimer(): void {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
  }

  return createStore<LibraryStoreState>((set, get) => {
    function applyHydrated(
      data: HydratedLibrary,
      incomingWarnings: StorageWarning[],
      options: { replaceWarnings?: boolean } = {},
    ): void {
      const readOnly =
        data.readOnlyIndex || data.futureVersionCardIds.length > 0;
      const readOnlyReason: ReadOnlyReason = data.readOnlyIndex
        ? "future-index"
        : data.futureVersionCardIds.length > 0
          ? "future-card"
          : null;
      const state = get();
      const warnings = options.replaceWarnings
        ? incomingWarnings
        : mergeWarnings(state.warnings, incomingWarnings);
      const unavailable = isStorageUnavailable(incomingWarnings);

      set({
        index: data.index,
        activeCardId: data.activeCard.id,
        activeCard: data.activeCard,
        hasHydrated: true,
        warnings,
        dismissedWarningCodes: clearReEmitted(
          state.dismissedWarningCodes,
          incomingWarnings,
        ),
        readOnly,
        readOnlyReason,
        saveStatus: readOnly ? "read-only" : unavailable ? "memory" : "saved",
        externalChangePending: false,
        storeNotice: null,
        exportError: null,
      });
    }

    function applyWarningsAndDismissals(incoming: StorageWarning[]): void {
      if (incoming.length === 0) {
        return;
      }
      set((state) => ({
        warnings: mergeWarnings(state.warnings, incoming),
        dismissedWarningCodes: clearReEmitted(
          state.dismissedWarningCodes,
          incoming,
        ),
      }));
    }

    function applyWriteFailure(
      error: { code: LibraryError; fields?: Record<string, string[]> },
      rawWarnings: StorageWarning[],
      options?: SaveOptions,
    ): void {
      const incoming = withQuotaWarningOnError(error.code, rawWarnings);
      const state = get();
      const warnings = mergeWarnings(state.warnings, incoming);
      const dismissedWarningCodes = clearReEmitted(
        state.dismissedWarningCodes,
        incoming,
      );
      const unavailable = isStorageUnavailable(incoming, error.code);

      switch (error.code) {
        case "future_schema_version":
          set({
            warnings,
            dismissedWarningCodes,
            readOnly: true,
            readOnlyReason: "future-version",
            saveStatus: "read-only",
          });
          break;
        case "validation_failed":
          set({
            warnings,
            dismissedWarningCodes,
            saveStatus: unavailable ? "memory" : "unsaved",
          });
          options?.onValidationError?.(error.fields ?? {});
          break;
        case "card_not_found":
          set({
            warnings,
            dismissedWarningCodes: dismissedWarningCodes.includes(
              "card-not-found",
            )
              ? dismissedWarningCodes.filter(
                  (code) => code !== "card-not-found",
                )
              : dismissedWarningCodes,
            saveStatus: unavailable ? "memory" : "unsaved",
            storeNotice: "card-not-found",
          });
          break;
        case "storage_quota_exceeded":
          set({
            warnings,
            dismissedWarningCodes,
            saveStatus: unavailable ? "memory" : "quota",
          });
          break;
        default:
          set({
            warnings,
            dismissedWarningCodes,
            saveStatus: unavailable ? "memory" : "unsaved",
          });
          break;
      }
    }

    async function performSave(entry: {
      patch: CardPatch;
      options?: SaveOptions;
      epoch: number;
    }): Promise<void> {
      const activeCardId = get().activeCardId;
      if (!activeCardId) {
        return;
      }
      const result = await getStorage().saveCard(activeCardId, entry.patch);
      if (get().mutationEpoch !== entry.epoch) {
        return;
      }

      if (result.ok) {
        const incoming = result.warnings;
        const state = get();
        const warnings = mergeWarnings(state.warnings, incoming);
        const unavailable = isStorageUnavailable(incoming);
        set({
          activeCard: result.data,
          warnings,
          dismissedWarningCodes: clearReEmitted(
            state.dismissedWarningCodes,
            incoming,
          ),
          saveStatus: unavailable ? "memory" : "saved",
        });
        return;
      }

      applyWriteFailure(result.error, result.warnings, entry.options);
    }

    function withQuotaWarningOnError(
      code: LibraryError,
      warnings: StorageWarning[],
    ): StorageWarning[] {
      if (code !== "storage_quota_exceeded") {
        return warnings;
      }
      return withQuotaWarning(warnings);
    }

    return {
      index: null,
      activeCardId: null,
      activeCard: null,
      hasHydrated: false,
      saveStatus: "loading",
      warnings: [],
      storeNotice: null,
      readOnly: false,
      readOnlyReason: null,
      externalChangePending: false,
      isExporting: false,
      exportError: null,
      dismissedWarningCodes: [],
      mutationEpoch: 0,

      hydrate() {
        if (hydrateInFlight) {
          return hydrateInFlight;
        }
        const run = (async () => {
          const result = await getStorage().hydrate();
          if (result.ok) {
            applyHydrated(result.data, result.warnings);
            return;
          }
          const incoming = result.warnings;
          const state = get();
          applyWarningsAndDismissals(
            hydrateFailureWarnings(result.error.code, incoming),
          );
          const unavailable = isStorageUnavailable(incoming, result.error.code);
          const future = result.error.code === "future_schema_version";
          set({
            hasHydrated: true,
            readOnly: future ? true : state.readOnly,
            readOnlyReason: future ? "future-version" : state.readOnlyReason,
            saveStatus: future
              ? "read-only"
              : unavailable
                ? "memory"
                : "unsaved",
          });
        })();
        hydrateInFlight = run;
        void run.finally(() => {
          if (hydrateInFlight === run) {
            hydrateInFlight = null;
          }
        });
        return run;
      },

      scheduleSave(patch, options) {
        const state = get();
        if (!state.hasHydrated || state.readOnly || !state.activeCardId) {
          return;
        }
        clearSaveTimer();
        const epoch = state.mutationEpoch + 1;
        pendingSave = { patch, options, epoch };
        set({ mutationEpoch: epoch, saveStatus: "saving" });
        saveTimer = setTimeout(() => {
          saveTimer = null;
          const entry = pendingSave;
          pendingSave = null;
          if (!entry) {
            return;
          }
          const current = get();
          if (!current.hasHydrated || current.readOnly) {
            return;
          }
          void performSave(entry);
        }, debounceMs);
      },

      async flushSave() {
        clearSaveTimer();
        const entry = pendingSave;
        pendingSave = null;
        if (!entry) {
          return;
        }
        const state = get();
        if (!state.hasHydrated || state.readOnly) {
          return;
        }
        await performSave(entry);
      },

      async resetActiveCard() {
        const state = get();
        if (!state.hasHydrated || state.readOnly || !state.activeCardId) {
          return null;
        }
        const nextEpoch = state.mutationEpoch + 1;
        clearSaveTimer();
        pendingSave = null;
        set({ mutationEpoch: nextEpoch });

        const result = await getStorage().resetCard(state.activeCardId);
        if (get().mutationEpoch !== nextEpoch) {
          return null;
        }

        if (result.ok) {
          const incoming = result.warnings;
          const current = get();
          const unavailable = isStorageUnavailable(incoming);
          set({
            activeCard: result.data,
            warnings: mergeWarnings(current.warnings, incoming),
            dismissedWarningCodes: clearReEmitted(
              current.dismissedWarningCodes,
              incoming,
            ),
            saveStatus: unavailable ? "memory" : "saved",
            externalChangePending: false,
            storeNotice: null,
            exportError: null,
          });
          return result.data;
        }

        applyWriteFailure(result.error, result.warnings);
        return null;
      },

      async reloadExternal() {
        const nextEpoch = get().mutationEpoch + 1;
        clearSaveTimer();
        pendingSave = null;
        set({
          mutationEpoch: nextEpoch,
          storeNotice: null,
          exportError: null,
        });

        const result = await getStorage().hydrate();
        if (get().mutationEpoch !== nextEpoch) {
          return null;
        }
        if (result.ok) {
          applyHydrated(result.data, result.warnings, {
            replaceWarnings: true,
          });
          return result.data.activeCard;
        }
        const incoming = result.warnings;
        applyWarningsAndDismissals(
          hydrateFailureWarnings(result.error.code, incoming),
        );
        const unavailable = isStorageUnavailable(incoming, result.error.code);
        const future = result.error.code === "future_schema_version";
        set({
          hasHydrated: true,
          externalChangePending: false,
          readOnly: future ? true : get().readOnly,
          readOnlyReason: future ? "future-version" : get().readOnlyReason,
          saveStatus: future ? "read-only" : unavailable ? "memory" : "unsaved",
        });
        return null;
      },

      subscribeExternal() {
        const storage = getStorage();
        return storage.subscribe((event: LibraryChangeEvent) => {
          const state = get();
          if (!state.hasHydrated) {
            return;
          }
          const matchesActiveCard =
            event.kind === "card" &&
            state.activeCardId !== null &&
            event.key === `${CARD_KEY_PREFIX}${state.activeCardId}`;
          if (
            event.kind === "cleared" ||
            event.kind === "index" ||
            matchesActiveCard
          ) {
            set({ externalChangePending: true });
          }
        });
      },

      cancelPendingSave() {
        clearSaveTimer();
        pendingSave = null;
      },

      dismissNotice(code) {
        set((state) => ({
          dismissedWarningCodes: state.dismissedWarningCodes.includes(code)
            ? state.dismissedWarningCodes
            : [...state.dismissedWarningCodes, code],
          storeNotice: code === "card-not-found" ? null : state.storeNotice,
        }));
      },

      clearExternalChange() {
        set({ externalChangePending: false });
      },

      setExporting(isExporting) {
        set({ isExporting });
      },

      setExportError(exportError) {
        set({ exportError });
      },
    };
  });
}
