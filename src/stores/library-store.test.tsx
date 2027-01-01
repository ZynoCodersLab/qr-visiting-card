import { describe, expect, it, vi } from "vitest";
import {
  CARD_KEY_PREFIX,
  SCHEMA_VERSION,
  createDefaultCard,
  type CardRecord,
  type LibraryIndex,
} from "@/lib/schema";
import { err, ok, warning, type Result } from "@/lib/result";
import type {
  HydratedLibrary,
  LibraryError,
  LibraryStorage,
} from "@/lib/storage/library-storage";
import type { LibraryChangeEvent } from "@/lib/storage/card-store";
import { createLibraryStore } from "@/stores/library-store";

const NOW = "2026-01-02T03:04:05.000Z";
const CARD_ID = "00000000-0000-4000-8000-000000000001";

function makeCard(overrides: Partial<CardRecord> = {}): CardRecord {
  return {
    ...createDefaultCard({ id: CARD_ID, now: NOW }),
    fullName: "Ada Lovelace",
    phone: "+1 555 010 2000",
    ...overrides,
  };
}

function makeHydrated(
  card: CardRecord,
  overrides: Partial<HydratedLibrary> = {},
): HydratedLibrary {
  const index: LibraryIndex = {
    schemaVersion: SCHEMA_VERSION,
    activeCardId: card.id,
    cardIds: [card.id],
    exportLayout: "single",
    updatedAt: NOW,
  };
  return {
    index,
    cards: [card],
    activeCard: card,
    quarantinedRaw: {},
    missingLogoCardIds: [],
    futureVersionCardIds: [],
    readOnlyIndex: false,
    ...overrides,
  };
}

function makeStorage(card: CardRecord = makeCard()) {
  const listeners = new Set<(event: LibraryChangeEvent) => void>();
  const hydrate = vi.fn<() => Promise<Result<HydratedLibrary, LibraryError>>>();
  const saveCard =
    vi.fn<
      (
        cardId: string,
        patch: Record<string, unknown>,
      ) => Promise<Result<CardRecord, LibraryError>>
    >();
  const resetCard =
    vi.fn<(cardId: string) => Promise<Result<CardRecord, LibraryError>>>();
  hydrate.mockResolvedValue(ok(makeHydrated(card)));
  saveCard.mockImplementation(async (_cardId, patch) =>
    ok({ ...card, ...patch, updatedAt: NOW } as CardRecord),
  );
  resetCard.mockResolvedValue(ok(createDefaultCard({ id: card.id, now: NOW })));
  const storage = {
    hydrate,
    saveCard,
    resetCard,
    subscribe: vi.fn((listener: (event: LibraryChangeEvent) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }),
  } as unknown as LibraryStorage;
  return {
    storage,
    hydrate,
    saveCard,
    resetCard,
    emit(event: LibraryChangeEvent) {
      for (const listener of listeners) {
        listener(event);
      }
    },
  };
}

const unavailableWarning = warning(
  "storage-unavailable",
  "Browser storage is unavailable. Changes are kept for this session only.",
);
const quotaWarning = warning(
  "storage-quota-exceeded",
  "Browser storage is full. Earlier saved data was kept.",
);

describe("createLibraryStore", () => {
  it("creates storage lazily and hydrates active card state", async () => {
    const fake = makeStorage();
    const storageFactory = vi.fn(() => fake.storage);
    const store = createLibraryStore({
      storage: storageFactory,
      debounceMs: 5,
    });

    expect(storageFactory).not.toHaveBeenCalled();
    expect(store.getState().hasHydrated).toBe(false);
    expect(store.getState().saveStatus).toBe("loading");

    await store.getState().hydrate();

    expect(storageFactory).toHaveBeenCalledTimes(1);
    expect(store.getState().hasHydrated).toBe(true);
    expect(store.getState().activeCard?.fullName).toBe("Ada Lovelace");
    expect(store.getState().activeCardId).toBe(CARD_ID);
    expect(store.getState().saveStatus).toBe("saved");
  });

  it("debounces saves and flushes them on demand", async () => {
    vi.useFakeTimers();
    try {
      const fake = makeStorage();
      const store = createLibraryStore({
        storage: () => fake.storage,
        debounceMs: 300,
      });
      await store.getState().hydrate();

      store.getState().scheduleSave({ fullName: "Grace Hopper" });
      expect(store.getState().saveStatus).toBe("saving");
      await vi.advanceTimersByTimeAsync(299);
      expect(fake.saveCard).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(fake.saveCard).toHaveBeenCalledTimes(1);
      expect(fake.saveCard).toHaveBeenCalledWith(CARD_ID, {
        fullName: "Grace Hopper",
      });
      expect(store.getState().saveStatus).toBe("saved");
      expect(store.getState().activeCard?.fullName).toBe("Grace Hopper");

      store.getState().scheduleSave({ phone: "+1 555 010 9999" });
      await store.getState().flushSave();
      expect(fake.saveCard).toHaveBeenCalledTimes(2);
      expect(store.getState().saveStatus).toBe("saved");
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancels pending saves and blocks saves before hydration or while read only", async () => {
    vi.useFakeTimers();
    try {
      const fake = makeStorage();
      const store = createLibraryStore({
        storage: () => fake.storage,
        debounceMs: 10,
      });

      store.getState().scheduleSave({ fullName: "Before hydration" });
      await vi.advanceTimersByTimeAsync(20);
      expect(fake.saveCard).not.toHaveBeenCalled();

      await store.getState().hydrate();
      store.getState().scheduleSave({ fullName: "Pending" });
      store.getState().cancelPendingSave();
      await vi.advanceTimersByTimeAsync(20);
      expect(fake.saveCard).not.toHaveBeenCalled();

      fake.hydrate.mockResolvedValueOnce(
        ok(
          makeHydrated(makeCard(), {
            readOnlyIndex: true,
          }),
        ),
      );
      const readOnlyStore = createLibraryStore({
        storage: () => fake.storage,
        debounceMs: 10,
      });
      await readOnlyStore.getState().hydrate();
      expect(readOnlyStore.getState().readOnly).toBe(true);
      expect(readOnlyStore.getState().readOnlyReason).toBe("future-index");
      expect(readOnlyStore.getState().saveStatus).toBe("read-only");
      readOnlyStore.getState().scheduleSave({ fullName: "Blocked" });
      await vi.advanceTimersByTimeAsync(20);
      expect(fake.saveCard).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("drops stale async save completions using mutationEpoch", async () => {
    const fake = makeStorage();
    let resolveFirst:
      ((value: Result<CardRecord, LibraryError>) => void) | undefined;
    fake.saveCard.mockImplementationOnce(
      () =>
        new Promise<Result<CardRecord, LibraryError>>((resolve) => {
          resolveFirst = resolve;
        }),
    );
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();

    store.getState().scheduleSave({ fullName: "First edit" });
    const flush = store.getState().flushSave();
    store.getState().scheduleSave({ fullName: "Second edit" });

    resolveFirst?.(ok(makeCard({ fullName: "First edit" })));
    await flush;

    expect(store.getState().activeCard?.fullName).toBe("Ada Lovelace");
    expect(store.getState().saveStatus).toBe("saving");

    await store.getState().flushSave();
    expect(store.getState().activeCard?.fullName).toBe("Second edit");
  });

  it("maps save failures to safe statuses and notices", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();

    const validationErrors: Record<string, string[]>[] = [];
    fake.saveCard.mockResolvedValueOnce(
      err("validation_failed", "Some card fields need attention.", {
        fields: { fullName: ["Name is required."] },
      }),
    );
    store.getState().scheduleSave(
      { fullName: "" },
      {
        onValidationError: (fields) => validationErrors.push(fields),
      },
    );
    await store.getState().flushSave();
    expect(store.getState().saveStatus).toBe("unsaved");
    expect(validationErrors).toEqual([{ fullName: ["Name is required."] }]);

    fake.saveCard.mockResolvedValueOnce(
      err("card_not_found", "The card could not be found."),
    );
    store.getState().scheduleSave({ fullName: "Missing" });
    await store.getState().flushSave();
    expect(store.getState().storeNotice).toBe("card-not-found");
    expect(store.getState().saveStatus).toBe("unsaved");

    fake.saveCard.mockResolvedValueOnce(
      err("storage_quota_exceeded", "Browser storage is full.", {
        warnings: [quotaWarning],
      }),
    );
    store.getState().scheduleSave({ fullName: "Too big" });
    await store.getState().flushSave();
    expect(store.getState().saveStatus).toBe("quota");
    expect(
      store
        .getState()
        .warnings.some((item) => item.code === "storage-quota-exceeded"),
    ).toBe(true);

    fake.saveCard.mockResolvedValueOnce(
      err("future_schema_version", "Newer app version."),
    );
    store.getState().scheduleSave({ fullName: "Future" });
    await store.getState().flushSave();
    expect(store.getState().readOnly).toBe(true);
    expect(store.getState().readOnlyReason).toBe("future-version");
    expect(store.getState().saveStatus).toBe("read-only");
  });

  it("keeps memory fallback status and deduplicates warnings", async () => {
    const fake = makeStorage();
    fake.hydrate.mockResolvedValueOnce(
      ok(makeHydrated(makeCard()), [unavailableWarning, unavailableWarning]),
    );
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();

    expect(store.getState().saveStatus).toBe("memory");
    expect(store.getState().warnings).toHaveLength(1);

    store.getState().dismissNotice("storage-unavailable");
    expect(store.getState().dismissedWarningCodes).toContain(
      "storage-unavailable",
    );

    fake.saveCard.mockResolvedValueOnce(
      ok(makeCard({ fullName: "Session" }), [unavailableWarning]),
    );
    store.getState().scheduleSave({ fullName: "Session" });
    await store.getState().flushSave();

    expect(store.getState().saveStatus).toBe("memory");
    expect(store.getState().warnings).toHaveLength(1);
    expect(store.getState().dismissedWarningCodes).not.toContain(
      "storage-unavailable",
    );
  });

  it("hydrates future card read only states", async () => {
    const fake = makeStorage();
    fake.hydrate.mockResolvedValueOnce(
      ok(
        makeHydrated(makeCard(), {
          futureVersionCardIds: [CARD_ID],
        }),
      ),
    );
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();
    expect(store.getState().readOnly).toBe(true);
    expect(store.getState().readOnlyReason).toBe("future-card");
    expect(store.getState().saveStatus).toBe("read-only");
  });

  it("resets the active card, clears notices, and drops stale saves", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();
    store
      .getState()
      .setExportError("Could not create the PNG file. Try again.");
    store.getState().dismissNotice("card-not-found");

    const resetCard = await store.getState().resetActiveCard();

    expect(fake.resetCard).toHaveBeenCalledWith(CARD_ID);
    expect(resetCard?.fullName).toBe("");
    expect(store.getState().activeCard?.fullName).toBe("");
    expect(store.getState().exportError).toBeNull();
    expect(store.getState().storeNotice).toBeNull();
    expect(store.getState().saveStatus).toBe("saved");

    fake.resetCard.mockResolvedValueOnce(
      ok(createDefaultCard({ id: CARD_ID, now: NOW }), [unavailableWarning]),
    );
    const resetInMemory = await store.getState().resetActiveCard();
    expect(resetInMemory?.fullName).toBe("");
    expect(store.getState().saveStatus).toBe("memory");
    expect(store.getState().warnings).toContainEqual(unavailableWarning);

    fake.resetCard.mockResolvedValueOnce(
      err("future_schema_version", "Newer app version."),
    );
    const failed = await store.getState().resetActiveCard();
    expect(failed).toBeNull();
    expect(store.getState().readOnlyReason).toBe("future-version");
  });

  it("subscribes to relevant cross-tab events and reloads latest data", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    const unsubscribe = store.getState().subscribeExternal();
    await store.getState().hydrate();

    fake.emit({ key: `${CARD_KEY_PREFIX}${CARD_ID}`, kind: "card" });
    expect(store.getState().externalChangePending).toBe(true);
    store.getState().clearExternalChange();
    expect(store.getState().externalChangePending).toBe(false);

    fake.emit({ key: `${CARD_KEY_PREFIX}other`, kind: "card" });
    expect(store.getState().externalChangePending).toBe(false);

    fake.emit({ key: "index", kind: "index" });
    expect(store.getState().externalChangePending).toBe(true);

    fake.hydrate.mockResolvedValueOnce(
      ok(makeHydrated(makeCard({ fullName: "Latest from other tab" }))),
    );
    expect(await store.getState().reloadExternal()).toMatchObject({
      fullName: "Latest from other tab",
    });
    expect(store.getState().activeCard?.fullName).toBe("Latest from other tab");
    expect(store.getState().externalChangePending).toBe(false);
    expect(fake.hydrate).toHaveBeenCalledTimes(2);

    unsubscribe();
  });

  it("drops warnings that are no longer emitted after an external reload", async () => {
    const fake = makeStorage();
    fake.hydrate.mockResolvedValueOnce(
      ok(makeHydrated(makeCard()), [unavailableWarning]),
    );
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();
    expect(store.getState().warnings).toEqual([unavailableWarning]);
    expect(store.getState().saveStatus).toBe("memory");

    fake.hydrate.mockResolvedValueOnce(
      ok(makeHydrated(makeCard({ fullName: "Latest from other tab" }))),
    );
    expect(await store.getState().reloadExternal()).toMatchObject({
      fullName: "Latest from other tab",
    });
    expect(store.getState().warnings).toEqual([]);
    expect(store.getState().saveStatus).toBe("saved");
  });

  it("returns null from reloadExternal when a newer mutation supersedes it", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();
    let resolveHydrate:
      ((value: Result<HydratedLibrary, LibraryError>) => void) | undefined;
    fake.hydrate.mockImplementationOnce(
      () =>
        new Promise<Result<HydratedLibrary, LibraryError>>((resolve) => {
          resolveHydrate = resolve;
        }),
    );

    const reload = store.getState().reloadExternal();
    store.getState().scheduleSave({ fullName: "Newer edit" });
    store.getState().cancelPendingSave();
    resolveHydrate?.(ok(makeHydrated(makeCard({ fullName: "Stale reload" }))));

    expect(await reload).toBeNull();
    expect(store.getState().activeCard?.fullName).toBe("Ada Lovelace");
  });

  // covers: AC-11
  it("keeps the external change banner when a newer edit supersedes reloadExternal", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    const unsubscribe = store.getState().subscribeExternal();
    await store.getState().hydrate();
    fake.emit({ key: `${CARD_KEY_PREFIX}${CARD_ID}`, kind: "card" });
    expect(store.getState().externalChangePending).toBe(true);

    let resolveHydrate:
      ((value: Result<HydratedLibrary, LibraryError>) => void) | undefined;
    fake.hydrate.mockImplementationOnce(
      () =>
        new Promise<Result<HydratedLibrary, LibraryError>>((resolve) => {
          resolveHydrate = resolve;
        }),
    );

    const reload = store.getState().reloadExternal();
    expect(store.getState().externalChangePending).toBe(true);
    store.getState().scheduleSave({ fullName: "Newer edit" });
    store.getState().cancelPendingSave();
    resolveHydrate?.(ok(makeHydrated(makeCard({ fullName: "Stale reload" }))));

    expect(await reload).toBeNull();
    expect(store.getState().externalChangePending).toBe(true);
    unsubscribe();
  });

  // covers: AC-9
  it("hydrates into memory fallback when storage reports it is unavailable", async () => {
    const fake = makeStorage();
    fake.hydrate.mockResolvedValueOnce(
      err("storage_unavailable", "Browser storage is unavailable.", {
        warnings: [unavailableWarning],
      }),
    );
    const store = createLibraryStore({ storage: () => fake.storage });

    await store.getState().hydrate();

    expect(store.getState().hasHydrated).toBe(true);
    expect(store.getState().saveStatus).toBe("memory");
    expect(store.getState().readOnly).toBe(false);
    expect(store.getState().warnings).toEqual([unavailableWarning]);
  });

  // covers: AC-11
  it("hydrates read only when storage reports a future schema version", async () => {
    const fake = makeStorage();
    fake.hydrate.mockResolvedValueOnce(
      err("future_schema_version", "Newer app version."),
    );
    const store = createLibraryStore({ storage: () => fake.storage });

    await store.getState().hydrate();

    expect(store.getState().hasHydrated).toBe(true);
    expect(store.getState().readOnly).toBe(true);
    expect(store.getState().readOnlyReason).toBe("future-version");
    expect(store.getState().saveStatus).toBe("read-only");
  });

  // covers: AC-9
  it("marks hydration unsaved for other storage errors", async () => {
    const fake = makeStorage();
    fake.hydrate.mockResolvedValueOnce(
      err("corrupt_entry", "Some stored data could not be read."),
    );
    const store = createLibraryStore({ storage: () => fake.storage });

    await store.getState().hydrate();

    expect(store.getState().hasHydrated).toBe(true);
    expect(store.getState().saveStatus).toBe("unsaved");
    expect(store.getState().readOnly).toBe(false);
    expect(store.getState().readOnlyReason).toBeNull();
    expect(store.getState().warnings).toContainEqual({
      code: "storage-unavailable",
      message:
        "Saved data could not be loaded. Your edits stay on screen so you can download a PNG.",
    });
  });

  // covers: AC-9
  it("does not flush a pending save before hydration or while read only", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();

    store.getState().scheduleSave({ fullName: "Pending" });
    store.setState({ hasHydrated: false });
    await store.getState().flushSave();
    expect(fake.saveCard).not.toHaveBeenCalled();

    store.setState({ hasHydrated: true });
    store.getState().scheduleSave({ fullName: "Pending again" });
    store.setState({ readOnly: true });
    await store.getState().flushSave();
    expect(fake.saveCard).not.toHaveBeenCalled();
  });

  // covers: AC-10
  it("cancels a pending debounced save when resetting the active card", async () => {
    vi.useFakeTimers();
    try {
      const fake = makeStorage();
      const store = createLibraryStore({
        storage: () => fake.storage,
        debounceMs: 300,
      });
      await store.getState().hydrate();
      store.getState().scheduleSave({ fullName: "Pending edit" });

      await store.getState().resetActiveCard();
      await vi.advanceTimersByTimeAsync(300);

      expect(fake.saveCard).not.toHaveBeenCalled();
      expect(store.getState().activeCard?.fullName).toBe("");
      expect(store.getState().saveStatus).toBe("saved");
    } finally {
      vi.useRealTimers();
    }
  });

  // covers: AC-10, AC-11
  it("maps reset failures to unsaved, notices, and quota statuses", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();

    fake.resetCard.mockResolvedValueOnce(
      err("validation_failed", "Some card fields need attention.", {
        fields: { fullName: ["Name is required."] },
      }),
    );
    expect(await store.getState().resetActiveCard()).toBeNull();
    expect(store.getState().saveStatus).toBe("unsaved");
    expect(store.getState().activeCard?.fullName).toBe("Ada Lovelace");

    store.getState().dismissNotice("card-not-found");
    fake.resetCard.mockResolvedValueOnce(
      err("card_not_found", "The card could not be found."),
    );
    expect(await store.getState().resetActiveCard()).toBeNull();
    expect(store.getState().storeNotice).toBe("card-not-found");
    expect(store.getState().dismissedWarningCodes).not.toContain(
      "card-not-found",
    );
    expect(store.getState().saveStatus).toBe("unsaved");

    fake.resetCard.mockResolvedValueOnce(
      err("storage_quota_exceeded", "Browser storage is full."),
    );
    expect(await store.getState().resetActiveCard()).toBeNull();
    expect(store.getState().saveStatus).toBe("quota");
    expect(
      store
        .getState()
        .warnings.some((item) => item.code === "storage-quota-exceeded"),
    ).toBe(true);
  });

  // covers: AC-11
  it("clears a dismissed card not found notice when a later save fails again", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();
    store.getState().dismissNotice("card-not-found");
    expect(store.getState().dismissedWarningCodes).toContain("card-not-found");

    fake.saveCard.mockResolvedValueOnce(
      err("card_not_found", "The card could not be found."),
    );
    store.getState().scheduleSave({ fullName: "Missing" });
    await store.getState().flushSave();

    expect(store.getState().storeNotice).toBe("card-not-found");
    expect(store.getState().dismissedWarningCodes).not.toContain(
      "card-not-found",
    );
  });

  // covers: AC-11
  it("ignores cross-tab events before hydration and reacts to cleared storage", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    const unsubscribe = store.getState().subscribeExternal();

    fake.emit({ key: `${CARD_KEY_PREFIX}${CARD_ID}`, kind: "card" });
    expect(store.getState().externalChangePending).toBe(false);

    await store.getState().hydrate();
    fake.emit({ key: null, kind: "cleared" });
    expect(store.getState().externalChangePending).toBe(true);

    unsubscribe();
  });

  // covers: AC-11
  it("clears the pending external change and maps failure when reloading fails", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    await store.getState().hydrate();
    const unsubscribe = store.getState().subscribeExternal();
    fake.emit({ key: `${CARD_KEY_PREFIX}${CARD_ID}`, kind: "card" });
    expect(store.getState().externalChangePending).toBe(true);

    fake.hydrate.mockResolvedValueOnce(
      err("storage_unavailable", "Browser storage is unavailable.", {
        warnings: [unavailableWarning],
      }),
    );
    await store.getState().reloadExternal();

    expect(store.getState().externalChangePending).toBe(false);
    expect(store.getState().saveStatus).toBe("memory");
    expect(store.getState().hasHydrated).toBe(true);
    expect(store.getState().warnings).toContainEqual(unavailableWarning);

    fake.emit({ key: `${CARD_KEY_PREFIX}${CARD_ID}`, kind: "card" });
    fake.hydrate.mockResolvedValueOnce(
      err("corrupt_entry", "Some stored data could not be read."),
    );
    await store.getState().reloadExternal();

    expect(store.getState().externalChangePending).toBe(false);
    expect(store.getState().saveStatus).toBe("unsaved");
    expect(store.getState().warnings).toContainEqual({
      code: "storage-unavailable",
      message:
        "Saved data could not be loaded. Your edits stay on screen so you can download a PNG.",
    });
    unsubscribe();
  });

  it("tracks export state", async () => {
    const fake = makeStorage();
    const store = createLibraryStore({ storage: () => fake.storage });
    store.getState().setExporting(true);
    store
      .getState()
      .setExportError("Could not create the PNG file. Try again.");
    expect(store.getState().isExporting).toBe(true);
    expect(store.getState().exportError).toBe(
      "Could not create the PNG file. Try again.",
    );
    store.getState().setExporting(false);
    store.getState().setExportError(null);
    expect(store.getState().isExporting).toBe(false);
    expect(store.getState().exportError).toBeNull();
  });
});
