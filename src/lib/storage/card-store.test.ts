import { describe, expect, it, vi } from "vitest";
import {
  createCardStore,
  type StorageEventLike,
  type StorageEventTargetLike,
  type StorageLike,
} from "@/lib/storage/card-store";
import {
  CARD_KEY_PREFIX,
  LIBRARY_INDEX_KEY,
  createDefaultCard,
  type LibraryIndex,
} from "@/lib/schema";

const NOW = "2026-01-02T03:04:05.000Z";

class MockStorage implements StorageLike {
  readonly map = new Map<string, string>();
  failSet: ((key: string, value: string) => unknown) | null = null;
  failGet: ((key: string) => unknown) | null = null;
  failRemove: ((key: string) => unknown) | null = null;

  getItem(key: string): string | null {
    if (this.failGet) {
      const error = this.failGet(key);
      if (error) {
        throw error;
      }
    }
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.failSet) {
      const error = this.failSet(key, value);
      if (error) {
        throw error;
      }
    }
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    if (this.failRemove) {
      const error = this.failRemove(key);
      if (error) {
        throw error;
      }
    }
    this.map.delete(key);
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  get length(): number {
    return this.map.size;
  }
}

class FakeEventTarget implements StorageEventTargetLike {
  readonly listeners = new Map<
    string,
    Set<(event: StorageEventLike) => void>
  >();

  addEventListener(
    type: "storage",
    listener: (event: StorageEventLike) => void,
  ): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(
    type: "storage",
    listener: (event: StorageEventLike) => void,
  ): void {
    this.listeners.get(type)?.delete(listener);
  }

  emit(event: StorageEventLike): void {
    for (const listener of this.listeners.get("storage") ?? []) {
      listener(event);
    }
  }
}

function quotaError(): Error {
  return Object.assign(new Error("quota"), { name: "QuotaExceededError" });
}

function securityError(): Error {
  return Object.assign(new Error("blocked"), { name: "SecurityError" });
}

function makeIndex(overrides: Partial<LibraryIndex> = {}): LibraryIndex {
  const card = createDefaultCard({
    id: "11111111-1111-4111-8111-111111111111",
    now: NOW,
  });
  return {
    schemaVersion: 1,
    activeCardId: card.id,
    cardIds: [card.id],
    exportLayout: "single",
    updatedAt: NOW,
    ...overrides,
  };
}

function makeCard(id = "11111111-1111-4111-8111-111111111111") {
  return createDefaultCard({ id, now: NOW });
}

describe("createCardStore", () => {
  // covers: AC-4
  it("writes and reads the index and card records under the contract keys", () => {
    const storage = new MockStorage();
    const store = createCardStore(storage);
    const card = makeCard();
    const index = makeIndex();

    expect(store.writeCard(card)).toEqual({
      ok: true,
      data: undefined,
      warnings: [],
    });
    expect(store.writeIndex(index)).toEqual({
      ok: true,
      data: undefined,
      warnings: [],
    });

    expect(
      JSON.parse(storage.map.get(`${CARD_KEY_PREFIX}${card.id}`)!),
    ).toEqual(card);
    expect(JSON.parse(storage.map.get(LIBRARY_INDEX_KEY)!)).toEqual(index);
    expect(store.readCard(card.id)).toEqual({
      ok: true,
      data: card,
      warnings: [],
    });
    expect(store.readIndex()).toEqual({
      ok: true,
      data: index,
      warnings: [],
    });
    expect(store.isUsingMemoryFallback()).toBe(false);
  });

  // covers: AC-4, AC-10
  it("returns null for missing records", () => {
    const store = createCardStore(new MockStorage());
    expect(store.readIndex().ok && store.readIndex()).toMatchObject({
      ok: true,
      data: null,
    });
    expect(store.readCard("11111111-1111-4111-8111-111111111111")).toEqual({
      ok: true,
      data: null,
      warnings: [],
    });
  });

  // covers: AC-4, AC-5
  it("lists only card keys sorted and removes cards", () => {
    const storage = new MockStorage();
    storage.map.set("unrelated", "value");
    const store = createCardStore(storage);
    const cardB = makeCard("22222222-2222-4222-8222-222222222222");
    const cardA = makeCard("11111111-1111-4111-8111-111111111111");
    store.writeCard(cardB);
    store.writeCard(cardA);
    store.writeIndex(makeIndex());

    const keys = store.listCardKeys();
    expect(keys.ok).toBe(true);
    if (keys.ok) {
      expect(keys.data).toEqual([
        `${CARD_KEY_PREFIX}${cardA.id}`,
        `${CARD_KEY_PREFIX}${cardB.id}`,
      ]);
    }

    expect(store.removeCard(cardA.id).ok).toBe(true);
    expect(
      store.readCard(cardA.id).ok && store.readCard(cardA.id),
    ).toMatchObject({
      ok: true,
      data: null,
    });
  });

  // covers: AC-9, AC-12
  it("isolates corrupt JSON and retains raw text in memory without leaking it in errors", () => {
    const storage = new MockStorage();
    const store = createCardStore(storage);
    const raw = '{"secret":"Ada Secret","schemaVersion":1';
    storage.map.set(LIBRARY_INDEX_KEY, raw);

    const result = store.readIndex();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("corrupt_entry");
      expect(result.warnings.map((item) => item.code)).toContain(
        "corrupt-entry-isolated",
      );
      expect(JSON.stringify(result)).not.toContain("Ada Secret");
    }
    expect(store.getQuarantinedRaw()[LIBRARY_INDEX_KEY]).toBe(raw);

    const card = makeCard();
    const cardRaw = JSON.stringify({ ...card, schemaVersion: 1, id: "bad" });
    storage.map.set(`${CARD_KEY_PREFIX}${card.id}`, cardRaw);
    const cardResult = store.readCard(card.id);
    expect(cardResult.ok).toBe(false);
    if (!cardResult.ok) {
      expect(cardResult.error.code).toBe("corrupt_entry");
    }
    expect(store.getQuarantinedRaw()[`${CARD_KEY_PREFIX}${card.id}`]).toBe(
      cardRaw,
    );
  });

  // covers: AC-9
  it("treats schemaVersion > 1 as read only future data", () => {
    const storage = new MockStorage();
    const store = createCardStore(storage);
    const card = makeCard();
    const futureCard = { ...card, schemaVersion: 2 };
    const futureIndex = { ...makeIndex(), schemaVersion: 2 };
    storage.map.set(`${CARD_KEY_PREFIX}${card.id}`, JSON.stringify(futureCard));
    storage.map.set(LIBRARY_INDEX_KEY, JSON.stringify(futureIndex));

    const readIndex = store.readIndex();
    expect(readIndex.ok).toBe(false);
    if (!readIndex.ok) {
      expect(readIndex.error.code).toBe("future_schema_version");
      expect(readIndex.warnings.map((item) => item.code)).toContain(
        "future-version-readonly",
      );
    }

    const writeIndex = store.writeIndex(makeIndex());
    expect(writeIndex.ok).toBe(false);
    if (!writeIndex.ok) {
      expect(writeIndex.error.code).toBe("future_schema_version");
    }
    expect(JSON.parse(storage.map.get(LIBRARY_INDEX_KEY)!).schemaVersion).toBe(
      2,
    );

    const writeCard = store.writeCard({ ...card, fullName: "Blocked" });
    expect(writeCard.ok).toBe(false);
    if (!writeCard.ok) {
      expect(writeCard.error.code).toBe("future_schema_version");
    }
    expect(
      JSON.parse(storage.map.get(`${CARD_KEY_PREFIX}${card.id}`)!)
        .schemaVersion,
    ).toBe(2);

    const removeCard = store.removeCard(card.id);
    expect(removeCard.ok).toBe(false);
    if (!removeCard.ok) {
      expect(removeCard.error.code).toBe("future_schema_version");
    }
  });

  // covers: AC-10
  it("preserves saved data and returns a quota warning when writes fail", () => {
    const storage = new MockStorage();
    const store = createCardStore(storage);
    const index = makeIndex();
    store.writeIndex(index);

    storage.failSet = () => quotaError();
    const updated = { ...index, exportLayout: "a4-grid" as const };
    const result = store.writeIndex(updated);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
      expect(result.warnings.map((item) => item.code)).toContain(
        "storage-quota-exceeded",
      );
    }
    expect(JSON.parse(storage.map.get(LIBRARY_INDEX_KEY)!)).toEqual(index);
    expect(store.isUsingMemoryFallback()).toBe(false);

    storage.failSet = null;
    const card = makeCard();
    const cardResult = store.writeCard(card);
    expect(cardResult.ok).toBe(true);
    storage.failSet = () => quotaError();
    const failedCard = store.writeCard({ ...card, fullName: "Ada" });
    expect(failedCard.ok).toBe(false);
    if (!failedCard.ok) {
      expect(failedCard.error.code).toBe("storage_quota_exceeded");
    }
    expect(
      JSON.parse(storage.map.get(`${CARD_KEY_PREFIX}${card.id}`)!).fullName,
    ).toBe("");
  });

  // covers: AC-10
  it("falls back to memory on SecurityError and emits storage-unavailable", () => {
    const storage = new MockStorage();
    storage.failGet = () => securityError();
    const store = createCardStore(storage);
    const index = makeIndex();

    const write = store.writeIndex(index);
    expect(write.ok).toBe(true);
    expect(write.warnings.map((item) => item.code)).toContain(
      "storage-unavailable",
    );
    expect(store.isUsingMemoryFallback()).toBe(true);
    expect(storage.map.size).toBe(0);

    const read = store.readIndex();
    expect(read.ok).toBe(true);
    if (read.ok) {
      expect(read.data).toEqual(index);
      expect(read.warnings.map((item) => item.code)).toContain(
        "storage-unavailable",
      );
    }
  });

  // covers: AC-10
  it("uses an in memory map when localStorage is unavailable", () => {
    const store = createCardStore(null);
    expect(store.isUsingMemoryFallback()).toBe(true);
    const card = makeCard();
    expect(store.writeCard(card).ok).toBe(true);
    const read = store.readCard(card.id);
    expect(read.ok).toBe(true);
    if (read.ok) {
      expect(read.data).toEqual(card);
      expect(read.warnings.map((item) => item.code)).toContain(
        "storage-unavailable",
      );
    }
    const keys = store.listCardKeys();
    expect(keys.ok).toBe(true);
    if (keys.ok) {
      expect(keys.data).toEqual([`${CARD_KEY_PREFIX}${card.id}`]);
    }
  });

  // covers: AC-11
  it("subscribes to matching storage events and ignores other areas and keys", () => {
    const storage = new MockStorage();
    const otherStorage = new MockStorage();
    const target = new FakeEventTarget();
    const store = createCardStore(storage, target);
    const listener = vi.fn();
    const unsubscribe = store.subscribeLibraryChanges(listener);

    target.emit({ key: "unrelated", storageArea: storage });
    target.emit({ key: LIBRARY_INDEX_KEY, storageArea: otherStorage });
    target.emit({ key: LIBRARY_INDEX_KEY, storageArea: storage });
    target.emit({
      key: `${CARD_KEY_PREFIX}11111111-1111-4111-8111-111111111111`,
      storageArea: storage,
    });
    target.emit({ key: null, storageArea: storage });

    expect(listener.mock.calls).toEqual([
      [{ key: LIBRARY_INDEX_KEY, kind: "index" }],
      [
        {
          key: `${CARD_KEY_PREFIX}11111111-1111-4111-8111-111111111111`,
          kind: "card",
        },
      ],
      [{ key: null, kind: "cleared" }],
    ]);

    unsubscribe();
    target.emit({ key: LIBRARY_INDEX_KEY, storageArea: storage });
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("rejects an invalid new index without touching storage", () => {
    // covers: AC-4, AC-5, AC-10
    const storage = new MockStorage();
    const store = createCardStore(storage);
    const invalid = makeIndex({
      activeCardId: "99999999-9999-4999-8999-999999999999",
    });
    const result = store.writeIndex(invalid);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("corrupt_entry");
    }
    expect(storage.map.size).toBe(0);
  });

  it("quarantines corrupt existing data before overwriting or removing it", () => {
    // covers: AC-9, AC-10
    const storage = new MockStorage();
    const store = createCardStore(storage);
    const card = makeCard();
    const key = `${CARD_KEY_PREFIX}${card.id}`;
    const corrupt = '{"secret":"Raw Draft","schemaVersion":1';
    storage.map.set(key, corrupt);

    const write = store.writeCard({ ...card, fullName: "Ada" });
    expect(write.ok).toBe(true);
    expect(write.warnings.map((item) => item.code)).toContain(
      "corrupt-entry-isolated",
    );
    expect(store.getQuarantinedRaw()[key]).toBe(corrupt);
    expect(JSON.parse(storage.map.get(key)!).fullName).toBe("Ada");

    storage.map.set(key, corrupt);
    const remove = store.removeCard(card.id);
    expect(remove.ok).toBe(true);
    if (remove.ok) {
      expect(remove.warnings.map((item) => item.code)).toContain(
        "corrupt-entry-isolated",
      );
    }
    expect(storage.map.has(key)).toBe(false);
  });

  it("preserves a card when removal hits quota and reports a warning", () => {
    // covers: AC-10
    const storage = new MockStorage();
    const store = createCardStore(storage);
    const card = makeCard();
    store.writeCard(card);
    const key = `${CARD_KEY_PREFIX}${card.id}`;

    storage.failRemove = () => quotaError();
    const result = store.removeCard(card.id);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
      expect(result.warnings.map((item) => item.code)).toContain(
        "storage-quota-exceeded",
      );
    }
    expect(JSON.parse(storage.map.get(key)!)).toEqual(card);
    expect(store.isUsingMemoryFallback()).toBe(false);
  });

  it("rejects schema-invalid card writes without overwriting valid data", () => {
    // covers: AC-3, AC-10
    const storage = new MockStorage();
    const store = createCardStore(storage);
    const card = makeCard();
    store.writeCard(card);
    const key = `${CARD_KEY_PREFIX}${card.id}`;
    const result = store.writeCard({ ...card, cornerRadius: 25 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("corrupt_entry");
    }
    expect(JSON.parse(storage.map.get(key)!)).toEqual(card);
  });
});
