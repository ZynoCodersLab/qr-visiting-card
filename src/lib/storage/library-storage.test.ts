import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import {
  BACKUP_FORMAT,
  CARD_KEY_PREFIX,
  LIBRARY_INDEX_KEY,
  SCHEMA_VERSION,
  STORAGE_KEY_PREFIX,
  createDefaultCard,
  type BackupEnvelope,
  type CardRecord,
  type ExportLayout,
  type LibraryIndex,
  type LogoRecord,
} from "@/lib/schema";
import type { Result } from "@/lib/result";
import {
  createCardStore,
  type CardStore,
  type StorageEventLike,
  type StorageEventTargetLike,
  type StorageLike,
} from "@/lib/storage/card-store";
import {
  createLogoStore,
  type KeyValStore,
  type LogoStore,
} from "@/lib/storage/logo-store";
import {
  createLibraryStorage,
  type LibraryStorage,
} from "@/lib/storage/library-storage";

const NOW = "2026-01-02T03:04:05.000Z";
const LATER = "2026-03-04T05:06:07.000Z";
const CARD_A_ID = "00000000-0000-4000-8000-000000000001";
const CARD_B_ID = "00000000-0000-4000-8000-000000000002";
const CARD_C_ID = "00000000-0000-4000-8000-000000000003";
const CARD_D_ID = "00000000-0000-4000-8000-000000000004";
const LOGO_A_ID = "00000000-0000-4000-8000-000000000101";
const LOGO_B_ID = "00000000-0000-4000-8000-000000000102";
const LOGO_C_ID = "00000000-0000-4000-8000-000000000103";
const DANGLING_LOGO_ID = "00000000-0000-4000-8000-000000007000";

function uuid(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function quotaError(): Error {
  const error = new Error("quota");
  error.name = "QuotaExceededError";
  return error;
}

function securityError(): Error {
  const error = new Error("blocked");
  error.name = "SecurityError";
  return error;
}

function pngDataUrl(width = 64, height = 32, totalBytes = 64): string {
  const bytes = new Uint8Array(totalBytes);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13, false);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

function makeCardRecord(overrides: Partial<CardRecord> = {}): CardRecord {
  return {
    ...createDefaultCard({ id: CARD_A_ID, now: NOW }),
    fullName: "Ada Lovelace",
    phone: "+1 555 010 2000",
    organization: "Analytical Engines",
    jobTitle: "Mathematician",
    email: "ada@example.com",
    website: "https://example.com/",
    address: "London",
    ...overrides,
  };
}

function makeLogoRecord(overrides: Partial<LogoRecord> = {}): LogoRecord {
  const width = overrides.width ?? 64;
  const height = overrides.height ?? 32;
  const byteSize = overrides.byteSize ?? 64;
  return {
    schemaVersion: SCHEMA_VERSION,
    id: LOGO_A_ID,
    dataUrl: overrides.dataUrl ?? pngDataUrl(width, height, byteSize),
    mimeType: "image/png",
    width,
    height,
    byteSize,
    originalName: "logo.png",
    createdAt: NOW,
    ...overrides,
  };
}

function makeEnvelope(overrides: Partial<BackupEnvelope> = {}): BackupEnvelope {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    scope: "library",
    exportedAt: NOW,
    includesLogos: true,
    exportLayout: "single",
    cards: [makeCardRecord()],
    logos: [],
    ...overrides,
  };
}

function makeCardBackupEnvelope(
  cards: CardRecord[],
  logos: LogoRecord[],
  includesLogos = true,
): BackupEnvelope {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    scope: "card",
    exportedAt: NOW,
    includesLogos,
    cards,
    logos,
  };
}

class MockStorage implements StorageLike {
  map = new Map<string, string>();
  failGet: ((key: string) => Error | null) | null = null;
  failSet: ((key: string, value: string) => Error | null) | null = null;
  failRemove: ((key: string) => Error | null) | null = null;

  get length(): number {
    return this.map.size;
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }

  getItem(key: string): string | null {
    const failure = this.failGet?.(key);
    if (failure) {
      throw failure;
    }
    return this.map.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    const failure = this.failSet?.(key, value);
    if (failure) {
      throw failure;
    }
    this.map.set(key, value);
  }

  removeItem(key: string): void {
    const failure = this.failRemove?.(key);
    if (failure) {
      throw failure;
    }
    this.map.delete(key);
  }
}

class MemoryKeyVal implements KeyValStore {
  map = new Map<string, unknown>();
  failGet: ((key: string) => Error | null) | null = null;
  failSet: ((key: string, value: unknown) => Error | null) | null = null;
  failDel: ((key: string) => Error | null) | null = null;
  failKeys: (() => Error | null) | null = null;
  failClear: (() => Error | null) | null = null;

  async get(key: string): Promise<unknown> {
    const failure = this.failGet?.(key);
    if (failure) {
      throw failure;
    }
    return this.map.get(key);
  }

  async set(key: string, value: unknown): Promise<void> {
    const failure = this.failSet?.(key, value);
    if (failure) {
      throw failure;
    }
    this.map.set(key, value);
  }

  async del(key: string): Promise<void> {
    const failure = this.failDel?.(key);
    if (failure) {
      throw failure;
    }
    this.map.delete(key);
  }

  async keys(): Promise<unknown[]> {
    const failure = this.failKeys?.();
    if (failure) {
      throw failure;
    }
    return [...this.map.keys()];
  }

  async clear(): Promise<void> {
    const failure = this.failClear?.();
    if (failure) {
      throw failure;
    }
    this.map.clear();
  }
}

class FakeEventTarget implements StorageEventTargetLike {
  private listeners = new Set<(event: StorageEventLike) => void>();

  addEventListener(
    _type: "storage",
    listener: (event: StorageEventLike) => void,
  ): void {
    this.listeners.add(listener);
  }

  removeEventListener(
    _type: "storage",
    listener: (event: StorageEventLike) => void,
  ): void {
    this.listeners.delete(listener);
  }

  emit(event: StorageEventLike): void {
    for (const listener of [...this.listeners]) {
      listener(event);
    }
  }

  get listenerCount(): number {
    return this.listeners.size;
  }
}

interface SetupOptions {
  storage?: MockStorage;
  adapter?: MemoryKeyVal;
  eventTarget?: FakeEventTarget;
  cardStore?: CardStore;
  logoStore?: LogoStore;
  initialNow?: string;
  initialId?: number;
}

interface Harness {
  storage: MockStorage;
  adapter: MemoryKeyVal;
  eventTarget: FakeEventTarget;
  cardStore: CardStore;
  logoStore: LogoStore;
  api: LibraryStorage;
  setNow(value: string): void;
}

function setup(options: SetupOptions = {}): Harness {
  const storage = options.storage ?? new MockStorage();
  const adapter = options.adapter ?? new MemoryKeyVal();
  const eventTarget = options.eventTarget ?? new FakeEventTarget();
  let now = options.initialNow ?? NOW;
  let nextId = options.initialId ?? 5000;
  const cardStore = options.cardStore ?? createCardStore(storage, eventTarget);
  const logoStore = options.logoStore ?? createLogoStore(adapter);
  const api = createLibraryStorage({
    cardStore,
    logoStore,
    clock: () => now,
    generateId: () => uuid(nextId++),
  });
  return {
    storage,
    adapter,
    eventTarget,
    cardStore,
    logoStore,
    api,
    setNow(value: string) {
      now = value;
    },
  };
}

function unwrap<T, E extends string>(result: Result<T, E>): T {
  if (!result.ok) {
    throw new Error(`${result.error.code}: ${result.error.message}`);
  }
  return result.data;
}

function warningCodes(result: { warnings: Array<{ code: string }> }): string[] {
  return result.warnings.map((item) => item.code);
}

function cardKey(cardId: string): string {
  return `${CARD_KEY_PREFIX}${cardId}`;
}

function seedLibrary(
  harness: Harness,
  cards: CardRecord[],
  options: {
    activeCardId?: string;
    exportLayout?: ExportLayout;
  } = {},
): LibraryIndex {
  const index: LibraryIndex = {
    schemaVersion: SCHEMA_VERSION,
    activeCardId: options.activeCardId ?? cards[0]!.id,
    cardIds: cards.map((card) => card.id),
    exportLayout: options.exportLayout ?? "single",
    updatedAt: NOW,
  };
  for (const card of cards) {
    harness.storage.map.set(cardKey(card.id), JSON.stringify(card));
  }
  harness.storage.map.set(LIBRARY_INDEX_KEY, JSON.stringify(index));
  return index;
}

describe("hydrate", () => {
  // covers: AC-2, AC-5, AC-10
  it("seeds a default card and index on an empty store", async () => {
    const h = setup();
    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const data = result.data;
    expect(data.cards).toHaveLength(1);
    expect(data.activeCard).toEqual(data.cards[0]);
    expect(data.activeCard.id).toBe(uuid(5000));
    expect(data.activeCard.fullName).toBe("");
    expect(data.activeCard.logoId).toBeNull();
    expect(data.index).toEqual({
      schemaVersion: SCHEMA_VERSION,
      activeCardId: data.activeCard.id,
      cardIds: [data.activeCard.id],
      exportLayout: "single",
      updatedAt: NOW,
    });
    expect(data.missingLogoCardIds).toEqual([]);
    expect(data.futureVersionCardIds).toEqual([]);
    expect(data.readOnlyIndex).toBe(false);
    expect(data.quarantinedRaw).toEqual({});
    expect(warningCodes(result)).toEqual([]);
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(
      JSON.stringify(data.index),
    );
    expect(
      JSON.parse(h.storage.map.get(cardKey(data.activeCard.id)) ?? "null"),
    ).toEqual(data.activeCard);
    expect(h.storage.map.size).toBe(2);
  });

  // covers: AC-9, AC-12
  it("isolates a corrupt card and preserves its raw text in memory", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    h.setNow(LATER);
    const created = unwrap(await h.api.createCard());
    const raw = "{not json for " + first.activeCard.id;
    h.storage.map.set(cardKey(first.activeCard.id), raw);

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards.map((card) => card.id)).toEqual([created.id]);
    expect(result.data.activeCard.id).toBe(created.id);
    expect(result.data.quarantinedRaw[cardKey(first.activeCard.id)]).toBe(raw);
    expect(warningCodes(result)).toContain("corrupt-entry-isolated");
  });

  // covers: AC-9, AC-10
  it("keeps a valid index untouched and uses an in-memory default when no listed card loads", async () => {
    const missingId = uuid(7001);
    const missingStorage = new MockStorage();
    const missingIndexRaw = JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      activeCardId: missingId,
      cardIds: [missingId],
      exportLayout: "single",
      updatedAt: NOW,
    });
    missingStorage.map.set(LIBRARY_INDEX_KEY, missingIndexRaw);
    const missing = await setup({ storage: missingStorage }).api.hydrate();
    expect(missing.ok).toBe(true);
    if (!missing.ok) {
      return;
    }
    expect(missing.data.cards).toHaveLength(1);
    expect(missing.data.cards[0]!.templateId).toBe("minimal-light");
    expect(missing.data.index.activeCardId).toBe(missing.data.cards[0]!.id);
    expect(missingStorage.map.get(LIBRARY_INDEX_KEY)).toBe(missingIndexRaw);
    expect(missingStorage.map.size).toBe(1);
    expect(warningCodes(missing)).toContain("corrupt-entry-isolated");

    const corruptId = uuid(7002);
    const corruptStorage = new MockStorage();
    const corruptIndexRaw = JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      activeCardId: corruptId,
      cardIds: [corruptId],
      exportLayout: "single",
      updatedAt: NOW,
    });
    const corruptRaw = "{corrupt card";
    corruptStorage.map.set(LIBRARY_INDEX_KEY, corruptIndexRaw);
    corruptStorage.map.set(cardKey(corruptId), corruptRaw);
    const corrupt = await setup({ storage: corruptStorage }).api.hydrate();
    expect(corrupt.ok).toBe(true);
    if (!corrupt.ok) {
      return;
    }
    expect(corrupt.data.cards).toHaveLength(1);
    expect(corruptStorage.map.get(LIBRARY_INDEX_KEY)).toBe(corruptIndexRaw);
    expect(corruptStorage.map.get(cardKey(corruptId))).toBe(corruptRaw);
    expect(warningCodes(corrupt)).toContain("corrupt-entry-isolated");

    const futureId = uuid(7003);
    const futureStorage = new MockStorage();
    const futureIndexRaw = JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      activeCardId: futureId,
      cardIds: [futureId],
      exportLayout: "single",
      updatedAt: NOW,
    });
    const futureRaw = JSON.stringify({
      ...makeCardRecord({ id: futureId }),
      schemaVersion: 2,
    });
    futureStorage.map.set(LIBRARY_INDEX_KEY, futureIndexRaw);
    futureStorage.map.set(cardKey(futureId), futureRaw);
    const future = await setup({ storage: futureStorage }).api.hydrate();
    expect(future.ok).toBe(true);
    if (!future.ok) {
      return;
    }
    expect(future.data.cards).toHaveLength(1);
    expect(future.data.futureVersionCardIds).toEqual([futureId]);
    expect(futureStorage.map.get(LIBRARY_INDEX_KEY)).toBe(futureIndexRaw);
    expect(futureStorage.map.get(cardKey(futureId))).toBe(futureRaw);
    expect(warningCodes(future)).toContain("future-version-readonly");
  });

  // covers: AC-9
  it("recovers orphan card keys sorted by createdAt when the index is corrupt", async () => {
    const storage = new MockStorage();
    const h = setup({ storage });
    storage.map.set(LIBRARY_INDEX_KEY, "{broken-index");
    const late = makeCardRecord({
      id: CARD_A_ID,
      createdAt: "2026-02-01T00:00:00.000Z",
      updatedAt: "2026-02-01T00:00:00.000Z",
    });
    const early = makeCardRecord({
      id: CARD_B_ID,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });
    const middle = makeCardRecord({
      id: CARD_C_ID,
      createdAt: "2026-01-15T00:00:00.000Z",
      updatedAt: "2026-01-15T00:00:00.000Z",
    });
    for (const card of [late, early, middle]) {
      storage.map.set(cardKey(card.id), JSON.stringify(card));
    }
    storage.map.set(`${STORAGE_KEY_PREFIX}unrelated`, "keep-me");

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards.map((card) => card.id)).toEqual([
      CARD_B_ID,
      CARD_C_ID,
      CARD_A_ID,
    ]);
    expect(result.data.activeCard.id).toBe(CARD_B_ID);
    expect(result.data.index.cardIds).toEqual([
      CARD_B_ID,
      CARD_C_ID,
      CARD_A_ID,
    ]);
    expect(result.data.quarantinedRaw[LIBRARY_INDEX_KEY]).toBe("{broken-index");
    expect(warningCodes(result)).toContain("recovered-orphan-cards");
    expect(storage.map.get(`${STORAGE_KEY_PREFIX}unrelated`)).toBe("keep-me");
    expect(JSON.parse(storage.map.get(LIBRARY_INDEX_KEY) ?? "null")).toEqual(
      result.data.index,
    );
  });

  // covers: AC-5, AC-9
  it("caps recovered orphan cards at the library hard limit", async () => {
    const storage = new MockStorage();
    const h = setup({ storage });
    storage.map.set(LIBRARY_INDEX_KEY, "{broken-index");
    for (let index = 0; index < 101; index += 1) {
      const timestamp = new Date(
        Date.UTC(2026, 0, 1, 0, 0, index),
      ).toISOString();
      const card = makeCardRecord({
        id: uuid(1000 + index),
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      storage.map.set(cardKey(card.id), JSON.stringify(card));
    }

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards).toHaveLength(100);
    expect(result.data.cards[0]!.id).toBe(uuid(1000));
    expect(result.data.cards[99]!.id).toBe(uuid(1099));
    expect(result.data.index.cardIds).toHaveLength(100);
    expect(warningCodes(result)).toContain("recovered-orphan-cards");
  });

  // covers: AC-9, AC-10
  it("keeps the library read only when the index has a future schema version", async () => {
    const storage = new MockStorage();
    const adapter = new MemoryKeyVal();
    const h = setup({ storage, adapter });
    const card = makeCardRecord({ id: CARD_A_ID });
    storage.map.set(cardKey(CARD_A_ID), JSON.stringify(card));
    const futureIndex = {
      schemaVersion: 2,
      activeCardId: CARD_A_ID,
      cardIds: [CARD_A_ID],
      exportLayout: "single",
      updatedAt: NOW,
    };
    storage.map.set(LIBRARY_INDEX_KEY, JSON.stringify(futureIndex));
    const orphan = makeLogoRecord({ id: LOGO_A_ID });
    adapter.map.set(orphan.id, orphan);

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.readOnlyIndex).toBe(true);
    expect(result.data.index.schemaVersion).toBe(SCHEMA_VERSION);
    expect(result.data.cards.map((item) => item.id)).toEqual([CARD_A_ID]);
    expect(result.data.activeCard.id).toBe(CARD_A_ID);
    expect(warningCodes(result)).toContain("future-version-readonly");
    expect(JSON.parse(storage.map.get(LIBRARY_INDEX_KEY) ?? "null")).toEqual(
      futureIndex,
    );
    expect(adapter.map.has(LOGO_A_ID)).toBe(true);
  });

  // covers: AC-9, AC-10
  it("isolates future-version card records and refuses writes without sweeping logos", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    const futureRaw = JSON.stringify({
      ...makeCardRecord({ id: CARD_B_ID }),
      schemaVersion: 2,
    });
    h.storage.map.set(cardKey(CARD_B_ID), futureRaw);
    const index = JSON.parse(
      h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
    ) as LibraryIndex;
    index.cardIds.push(CARD_B_ID);
    h.storage.map.set(LIBRARY_INDEX_KEY, JSON.stringify(index));
    const orphan = makeLogoRecord({ id: LOGO_A_ID });
    h.adapter.map.set(orphan.id, orphan);

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards.map((card) => card.id)).toEqual([
      first.activeCard.id,
    ]);
    expect(result.data.futureVersionCardIds).toEqual([CARD_B_ID]);
    expect(result.data.readOnlyIndex).toBe(false);
    expect(warningCodes(result)).toContain("future-version-readonly");
    expect(h.adapter.map.has(LOGO_A_ID)).toBe(true);

    const save = await h.api.saveCard(CARD_B_ID, { fullName: "New Name" });
    expect(save.ok).toBe(false);
    if (!save.ok) {
      expect(save.error.code).toBe("future_schema_version");
    }
    expect(h.storage.map.get(cardKey(CARD_B_ID))).toBe(futureRaw);
  });

  // covers: AC-10
  it("reports a dangling logo without erasing it until dismissed", async () => {
    const h = setup();
    const hydrated = unwrap(await h.api.hydrate());
    const cardId = hydrated.activeCard.id;
    const saved = unwrap(
      await h.api.saveCard(cardId, { logoId: DANGLING_LOGO_ID }),
    );
    expect(saved.logoId).toBe(DANGLING_LOGO_ID);

    const again = await h.api.hydrate();
    expect(again.ok).toBe(true);
    if (!again.ok) {
      return;
    }
    expect(again.data.missingLogoCardIds).toEqual([cardId]);
    expect(warningCodes(again)).toContain("missing-logo");
    expect(again.data.activeCard.logoId).toBe(DANGLING_LOGO_ID);

    const dismissed = unwrap(await h.api.dismissMissingLogo(cardId));
    expect(dismissed.logoId).toBeNull();

    const final = unwrap(await h.api.hydrate());
    expect(final.missingLogoCardIds).toEqual([]);
    expect(final.activeCard.logoId).toBeNull();
  });

  // covers: AC-10
  it("sweeps orphan logos only when the read is safe and keeps referenced logos", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    h.adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));

    const afterSweep = unwrap(await h.api.hydrate());
    expect(afterSweep.cards).toHaveLength(1);
    expect(h.adapter.map.has(LOGO_A_ID)).toBe(false);

    const attached = unwrap(
      await h.api.attachLogo(first.activeCard.id, {
        dataUrl: pngDataUrl(),
        originalName: "keep.png",
      }),
    );
    expect(attached.logoId).not.toBeNull();
    h.adapter.map.set(LOGO_B_ID, makeLogoRecord({ id: LOGO_B_ID }));

    const kept = unwrap(await h.api.hydrate());
    expect(kept.missingLogoCardIds).toEqual([]);
    expect(h.adapter.map.has(attached.logoId!)).toBe(true);
    expect(h.adapter.map.has(LOGO_B_ID)).toBe(false);
  });

  // covers: AC-10
  it("never sweeps IndexedDB logos when localStorage falls back to memory", async () => {
    const adapter = new MemoryKeyVal();
    adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    const cardStore = createCardStore(null);
    const h = setup({ adapter, cardStore });

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.activeCard.fullName).toBe("");
    expect(warningCodes(result)).toContain("storage-unavailable");
    expect(adapter.map.has(LOGO_A_ID)).toBe(true);
    expect(h.storage.map.size).toBe(0);
  });

  // covers: AC-10
  it("falls back to memory when localStorage throws SecurityError", async () => {
    const storage = new MockStorage();
    storage.failGet = () => securityError();
    const adapter = new MemoryKeyVal();
    adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    const cardStore = createCardStore(storage, new FakeEventTarget());
    const h = setup({ storage, adapter, cardStore });

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(cardStore.isUsingMemoryFallback()).toBe(true);
    expect(warningCodes(result)).toContain("storage-unavailable");
    expect(adapter.map.has(LOGO_A_ID)).toBe(true);
    expect(storage.map.size).toBe(0);

    const created = await h.api.createCard();
    expect(created.ok).toBe(true);
    if (created.ok) {
      expect(warningCodes(created)).toContain("storage-unavailable");
    }
    expect(storage.map.size).toBe(0);
  });

  // covers: AC-10
  it("returns an in-memory default with a quota warning when seeding cannot persist", async () => {
    const h = setup();
    h.storage.failSet = () => quotaError();

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.activeCard.fullName).toBe("");
    expect(warningCodes(result)).toContain("storage-quota-exceeded");
    expect(h.storage.map.size).toBe(0);
  });
});

describe("createCard and saveCard", () => {
  // covers: AC-2, AC-4, AC-5
  it("creates and activates a blank card with the next generated id", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    h.setNow(LATER);

    const result = await h.api.createCard();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const created = result.data;
    expect(created.id).toBe(uuid(5001));
    expect(created.fullName).toBe("");
    expect(created.createdAt).toBe(LATER);
    expect(created.updatedAt).toBe(LATER);
    expect(result.warnings).toEqual([]);

    const rawIndex = JSON.parse(
      h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
    ) as LibraryIndex;
    expect(rawIndex.activeCardId).toBe(created.id);
    expect(rawIndex.cardIds).toEqual([first.activeCard.id, created.id]);
    expect(rawIndex.updatedAt).toBe(LATER);
    expect(
      JSON.parse(h.storage.map.get(cardKey(created.id)) ?? "null"),
    ).toEqual(created);
  });

  // covers: AC-3, AC-10, AC-12
  it("rejects invalid overrides without echoing raw input or mutating storage", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);

    const result = await h.api.createCard({
      fullName: "x".repeat(121),
      phone: "+1 555 019 9999",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("validation_failed");
      expect(result.error.fields?.fullName?.length).toBeGreaterThan(0);
      expect(JSON.stringify(result)).not.toContain("+1 555 019 9999");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(h.storage.map.size).toBe(2);
    expect(first.activeCard.fullName).toBe("");
  });

  // covers: AC-2, AC-3, AC-5
  it("updates a card while preserving id and createdAt", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    const cardId = first.activeCard.id;
    h.setNow(LATER);

    const patched = unwrap(
      await h.api.saveCard(cardId, {
        fullName: "Grace Hopper",
        label: "Work",
        phone: "+1 555 010 3000",
        templateId: "midnight-dark",
        accentColor: "#abcdef",
      }),
    );
    expect(patched.id).toBe(cardId);
    expect(patched.createdAt).toBe(NOW);
    expect(patched.updatedAt).toBe(LATER);
    expect(patched.fullName).toBe("Grace Hopper");
    expect(patched.accentColor).toBe("#ABCDEF");
    expect(JSON.parse(h.storage.map.get(cardKey(cardId)) ?? "null")).toEqual(
      patched,
    );

    const savedFull = unwrap(
      await h.api.saveCard({
        ...patched,
        fullName: "Grace Brewster Hopper",
        createdAt: "2020-01-01T00:00:00.000Z",
      }),
    );
    expect(savedFull.id).toBe(cardId);
    expect(savedFull.createdAt).toBe(NOW);
    expect(savedFull.updatedAt).toBe(LATER);
    expect(savedFull.fullName).toBe("Grace Brewster Hopper");

    const missing = await h.api.saveCard(CARD_B_ID, { fullName: "Nobody" });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.code).toBe("card_not_found");
    }

    const storedBefore = h.storage.map.get(cardKey(cardId));
    const invalid = await h.api.saveCard(cardId, {
      fullName: "y".repeat(121),
      phone: "+1 555 018 8888",
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe("validation_failed");
      expect(invalid.error.fields?.fullName?.length).toBeGreaterThan(0);
      expect(JSON.stringify(invalid)).not.toContain("+1 555 018 8888");
    }
    expect(h.storage.map.get(cardKey(cardId))).toBe(storedBefore);
  });

  // covers: AC-5
  it("enforces the soft limit warning at 50 cards", async () => {
    const h = setup();
    const cards = Array.from({ length: 49 }, (_, index) =>
      makeCardRecord({ id: uuid(index + 1), fullName: `Card ${index}` }),
    );
    seedLibrary(h, cards);

    const hydrated = await h.api.hydrate();
    expect(hydrated.ok).toBe(true);
    if (!hydrated.ok) {
      return;
    }
    expect(hydrated.data.cards).toHaveLength(49);
    expect(warningCodes(hydrated)).not.toContain("library-soft-limit");

    const created = await h.api.createCard();
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    expect(warningCodes(created)).toContain("library-soft-limit");
    const rawIndex = JSON.parse(
      h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
    ) as LibraryIndex;
    expect(rawIndex.cardIds).toHaveLength(50);
  });

  // covers: AC-5
  it("enforces the hard limit of 100 cards for create and duplicate", async () => {
    const h = setup();
    const cards = Array.from({ length: 100 }, (_, index) =>
      makeCardRecord({ id: uuid(index + 1), fullName: `Card ${index}` }),
    );
    seedLibrary(h, cards);
    const hydrated = await h.api.hydrate();
    expect(hydrated.ok).toBe(true);
    if (!hydrated.ok) {
      return;
    }
    expect(hydrated.data.cards).toHaveLength(100);
    expect(warningCodes(hydrated)).toContain("library-soft-limit");

    const created = await h.api.createCard();
    expect(created.ok).toBe(false);
    if (!created.ok) {
      expect(created.error.code).toBe("library_limit_exceeded");
    }
    const duplicated = await h.api.duplicateCard(uuid(1));
    expect(duplicated.ok).toBe(false);
    if (!duplicated.ok) {
      expect(duplicated.error.code).toBe("library_limit_exceeded");
    }
    const cardKeys = [...h.storage.map.keys()].filter((key) =>
      key.startsWith(CARD_KEY_PREFIX),
    );
    expect(cardKeys).toHaveLength(100);
    expect(
      (
        JSON.parse(
          h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
        ) as LibraryIndex
      ).cardIds,
    ).toHaveLength(100);
  });
});

describe("setActiveCard and setExportLayout", () => {
  // covers: AC-4, AC-5
  it("updates the active card and export layout in the index", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    const second = unwrap(await h.api.createCard());
    h.setNow(LATER);

    const active = unwrap(await h.api.setActiveCard(first.activeCard.id));
    expect(active.activeCardId).toBe(first.activeCard.id);
    expect(active.updatedAt).toBe(LATER);
    expect(JSON.parse(h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null")).toEqual(
      active,
    );
    expect(second.id).not.toBe(first.activeCard.id);

    const layout = unwrap(await h.api.setExportLayout("a4-grid"));
    expect(layout.exportLayout).toBe("a4-grid");
    expect(layout.activeCardId).toBe(first.activeCard.id);
    expect(
      (
        JSON.parse(
          h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
        ) as LibraryIndex
      ).exportLayout,
    ).toBe("a4-grid");

    const missing = await h.api.setActiveCard(CARD_B_ID);
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.code).toBe("card_not_found");
    }

    const invalid = await h.api.setExportLayout(
      "tabloid" as unknown as ExportLayout,
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe("validation_failed");
    }
    expect(
      (
        JSON.parse(
          h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
        ) as LibraryIndex
      ).exportLayout,
    ).toBe("a4-grid");
  });
});

describe("duplicateCard", () => {
  // covers: AC-5, AC-6
  it("inserts a copy after the source, activates it, and clones its logo", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    const sourceId = first.activeCard.id;
    unwrap(await h.api.saveCard(sourceId, { fullName: "Ada Lovelace" }));
    const attached = unwrap(
      await h.api.attachLogo(sourceId, {
        dataUrl: pngDataUrl(),
        originalName: "ada.png",
      }),
    );
    h.setNow(LATER);

    const copy = unwrap(await h.api.duplicateCard(sourceId));
    expect(copy.id).not.toBe(sourceId);
    expect(copy.label).toBe("Ada Lovelace (Copy)");
    expect(copy.fullName).toBe("Ada Lovelace");
    expect(copy.logoId).not.toBeNull();
    expect(copy.logoId).not.toBe(attached.logoId);
    expect(copy.createdAt).toBe(LATER);
    expect(copy.updatedAt).toBe(LATER);

    const rawIndex = JSON.parse(
      h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
    ) as LibraryIndex;
    expect(rawIndex.cardIds).toEqual([sourceId, copy.id]);
    expect(rawIndex.activeCardId).toBe(copy.id);
    expect(rawIndex.updatedAt).toBe(LATER);

    const source = JSON.parse(
      h.storage.map.get(cardKey(sourceId)) ?? "null",
    ) as CardRecord;
    expect(source.logoId).toBe(attached.logoId);
    expect(source.label).toBe("");
    expect(h.adapter.map.get(attached.logoId!)).toEqual(
      makeLogoRecord({
        id: attached.logoId!,
        originalName: "ada.png",
        createdAt: NOW,
      }),
    );
    expect(h.adapter.map.get(copy.logoId!)).toEqual(
      makeLogoRecord({
        id: copy.logoId!,
        originalName: "ada.png",
        createdAt: LATER,
      }),
    );
    expect(h.adapter.map.size).toBe(2);
  });

  // covers: AC-5, AC-6
  it("truncates a long copied label while keeping the copy suffix", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    const sourceId = first.activeCard.id;
    const longLabel = "A".repeat(80);
    unwrap(await h.api.saveCard(sourceId, { label: longLabel }));

    const copy = unwrap(await h.api.duplicateCard(sourceId));
    expect(copy.label.length).toBeLessThanOrEqual(80);
    expect(copy.label).toBe(`${"A".repeat(73)} (Copy)`);
    expect(copy.logoId).toBeNull();
  });

  // covers: AC-6, AC-10
  it("clears a dangling logo on the copy with a missing-logo warning", async () => {
    const h = setup();
    seedLibrary(h, [
      makeCardRecord({
        id: CARD_A_ID,
        fullName: "Dangling",
        logoId: DANGLING_LOGO_ID,
      }),
    ]);
    unwrap(await h.api.hydrate());

    const result = await h.api.duplicateCard(CARD_A_ID);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.logoId).toBeNull();
    expect(warningCodes(result)).toContain("missing-logo");
    expect(h.adapter.map.size).toBe(0);
    const source = JSON.parse(
      h.storage.map.get(cardKey(CARD_A_ID)) ?? "null",
    ) as CardRecord;
    expect(source.logoId).toBe(DANGLING_LOGO_ID);
  });

  // covers: AC-6, AC-10
  it("cleans up cloned logos and cards when the index write fails", async () => {
    const h = setup();
    const first = unwrap(await h.api.hydrate());
    const sourceId = first.activeCard.id;
    const attached = unwrap(
      await h.api.attachLogo(sourceId, {
        dataUrl: pngDataUrl(),
        originalName: "ada.png",
      }),
    );
    h.storage.failSet = (key) =>
      key === LIBRARY_INDEX_KEY ? quotaError() : null;

    const result = await h.api.duplicateCard(sourceId);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
    }
    expect(h.adapter.map.size).toBe(1);
    expect(h.adapter.map.has(attached.logoId!)).toBe(true);
    expect(
      [...h.storage.map.keys()].filter((key) =>
        key.startsWith(CARD_KEY_PREFIX),
      ),
    ).toEqual([cardKey(sourceId)]);
    const rawIndex = JSON.parse(
      h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
    ) as LibraryIndex;
    expect(rawIndex.cardIds).toEqual([sourceId]);
  });
});

describe("resetCard and deleteCard", () => {
  // covers: AC-5, AC-6
  it("resets fields in place, keeps order and createdAt, and deletes the old logo", async () => {
    const adapter = new MemoryKeyVal();
    const h = setup({ adapter });
    const cardA = makeCardRecord({
      id: CARD_A_ID,
      label: "Old",
      fullName: "Ada",
      organization: "Org",
      templateId: "rounded-modern",
      accentColor: "#000000",
      backgroundColor: "#F0F0F0",
      cornerRadius: 12,
      logoId: LOGO_A_ID,
      cardSize: "eu",
      includeBleed: false,
      includeCropMarks: false,
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-02-02T00:00:00.000Z",
    });
    const cardB = makeCardRecord({
      id: CARD_B_ID,
      fullName: "Grace",
      logoId: LOGO_B_ID,
      createdAt: "2025-03-03T00:00:00.000Z",
      updatedAt: "2025-03-03T00:00:00.000Z",
    });
    seedLibrary(h, [cardA, cardB], {
      activeCardId: CARD_B_ID,
      exportLayout: "a4-grid",
    });
    adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    adapter.map.set(LOGO_B_ID, makeLogoRecord({ id: LOGO_B_ID }));
    h.setNow(LATER);

    const reset = unwrap(await h.api.resetCard(CARD_A_ID));
    expect(reset.id).toBe(CARD_A_ID);
    expect(reset.createdAt).toBe("2025-01-01T00:00:00.000Z");
    expect(reset.updatedAt).toBe(LATER);
    expect(reset.label).toBe("");
    expect(reset.fullName).toBe("");
    expect(reset.organization).toBe("");
    expect(reset.logoId).toBeNull();
    expect(reset.templateId).toBe("minimal-light");
    expect(reset.accentColor).toBe("#111827");
    expect(reset.backgroundColor).toBe("#FFFFFF");
    expect(reset.cornerRadius).toBe(0);
    expect(reset.cardSize).toBe("us");
    expect(reset.includeBleed).toBe(true);
    expect(reset.includeCropMarks).toBe(true);

    const rawIndex = JSON.parse(
      h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
    ) as LibraryIndex;
    expect(rawIndex.cardIds).toEqual([CARD_A_ID, CARD_B_ID]);
    expect(rawIndex.activeCardId).toBe(CARD_B_ID);
    expect(rawIndex.exportLayout).toBe("a4-grid");
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_A_ID)) ?? "null")).toEqual(
      reset,
    );
    expect(adapter.map.has(LOGO_A_ID)).toBe(false);
    expect(adapter.map.has(LOGO_B_ID)).toBe(true);
  });

  // covers: AC-5, AC-10
  it("deletes a card, activates a remaining one, and removes its logo", async () => {
    const adapter = new MemoryKeyVal();
    const h = setup({ adapter });
    seedLibrary(
      h,
      [
        makeCardRecord({ id: CARD_A_ID, logoId: LOGO_A_ID }),
        makeCardRecord({ id: CARD_B_ID, logoId: LOGO_B_ID }),
      ],
      { activeCardId: CARD_A_ID, exportLayout: "letter-grid" },
    );
    adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    adapter.map.set(LOGO_B_ID, makeLogoRecord({ id: LOGO_B_ID }));
    h.setNow(LATER);

    const index = unwrap(await h.api.deleteCard(CARD_A_ID));
    expect(index.cardIds).toEqual([CARD_B_ID]);
    expect(index.activeCardId).toBe(CARD_B_ID);
    expect(index.exportLayout).toBe("letter-grid");
    expect(index.updatedAt).toBe(LATER);
    expect(h.storage.map.has(cardKey(CARD_A_ID))).toBe(false);
    expect(h.storage.map.has(cardKey(CARD_B_ID))).toBe(true);
    expect(adapter.map.has(LOGO_A_ID)).toBe(false);
    expect(adapter.map.has(LOGO_B_ID)).toBe(true);
    expect(JSON.parse(h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null")).toEqual(
      index,
    );
  });

  // covers: AC-2, AC-5
  it("seeds a fresh default card when the last card is deleted", async () => {
    const adapter = new MemoryKeyVal();
    const h = setup({ adapter });
    seedLibrary(
      h,
      [makeCardRecord({ id: CARD_A_ID, fullName: "Only", logoId: LOGO_A_ID })],
      { exportLayout: "a4-grid" },
    );
    adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    h.setNow(LATER);

    const index = unwrap(await h.api.deleteCard(CARD_A_ID));
    const freshId = uuid(5000);
    expect(index.cardIds).toEqual([freshId]);
    expect(index.activeCardId).toBe(freshId);
    expect(index.exportLayout).toBe("a4-grid");
    expect(index.updatedAt).toBe(LATER);
    expect(h.storage.map.has(cardKey(CARD_A_ID))).toBe(false);
    expect(adapter.map.size).toBe(0);

    const hydrated = unwrap(await h.api.hydrate());
    expect(hydrated.cards).toHaveLength(1);
    expect(hydrated.activeCard.id).toBe(freshId);
    expect(hydrated.activeCard.fullName).toBe("");
    expect(hydrated.activeCard.templateId).toBe("minimal-light");
    expect(hydrated.index.exportLayout).toBe("a4-grid");
  });

  // covers: AC-5, AC-10
  it("returns card_not_found when deleting an unknown card", async () => {
    const h = setup();
    unwrap(await h.api.hydrate());
    const result = await h.api.deleteCard(CARD_B_ID);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("card_not_found");
    }
  });
});

describe("attachLogo, clearLogo, and dismissMissingLogo", () => {
  // covers: AC-6, AC-10
  it("stores a valid PNG, updates the card, and replaces and clears logos", async () => {
    const h = setup();
    const hydrated = unwrap(await h.api.hydrate());
    const cardId = hydrated.activeCard.id;
    h.setNow(LATER);

    const attached = unwrap(
      await h.api.attachLogo(cardId, {
        dataUrl: pngDataUrl(128, 64, 80),
        originalName: "ada.png",
      }),
    );
    expect(attached.id).toBe(cardId);
    expect(attached.createdAt).toBe(NOW);
    expect(attached.updatedAt).toBe(LATER);
    expect(attached.logoId).toBe(uuid(5001));
    expect(h.adapter.map.get(attached.logoId!)).toEqual(
      makeLogoRecord({
        id: uuid(5001),
        dataUrl: pngDataUrl(128, 64, 80),
        width: 128,
        height: 64,
        byteSize: 80,
        originalName: "ada.png",
        createdAt: LATER,
      }),
    );
    expect(JSON.parse(h.storage.map.get(cardKey(cardId)) ?? "null")).toEqual(
      attached,
    );

    const beforeInvalid = h.storage.map.get(cardKey(cardId));
    const invalid = await h.api.attachLogo(cardId, {
      dataUrl: "data:image/jpeg;base64,AAAA",
      originalName: "bad.jpg",
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe("logo_invalid");
    }
    expect(h.storage.map.get(cardKey(cardId))).toBe(beforeInvalid);
    expect(h.adapter.map.size).toBe(1);

    h.setNow("2026-04-05T06:07:08.000Z");
    const replaced = unwrap(
      await h.api.attachLogo(cardId, {
        dataUrl: pngDataUrl(32, 32, 40),
        originalName: "second.png",
      }),
    );
    expect(replaced.logoId).toBe(uuid(5002));
    expect(replaced.updatedAt).toBe("2026-04-05T06:07:08.000Z");
    expect(h.adapter.map.has(uuid(5001))).toBe(false);
    expect(h.adapter.map.has(uuid(5002))).toBe(true);
    expect(h.adapter.map.size).toBe(1);

    h.setNow("2026-05-06T07:08:09.000Z");
    const cleared = unwrap(await h.api.clearLogo(cardId));
    expect(cleared.logoId).toBeNull();
    expect(cleared.updatedAt).toBe("2026-05-06T07:08:09.000Z");
    expect(h.adapter.map.size).toBe(0);
    expect(JSON.parse(h.storage.map.get(cardKey(cardId)) ?? "null")).toEqual(
      cleared,
    );

    const clearedAgain = unwrap(await h.api.clearLogo(cardId));
    expect(clearedAgain).toEqual(cleared);
  });

  // covers: AC-6, AC-10
  it("cleans up the newly written logo when the card write fails", async () => {
    const h = setup();
    const hydrated = unwrap(await h.api.hydrate());
    const cardId = hydrated.activeCard.id;
    const first = unwrap(
      await h.api.attachLogo(cardId, {
        dataUrl: pngDataUrl(),
        originalName: "first.png",
      }),
    );
    expect(h.adapter.map.size).toBe(1);
    h.setNow(LATER);
    h.storage.failSet = (key) =>
      key === cardKey(cardId) ? quotaError() : null;

    const result = await h.api.attachLogo(cardId, {
      dataUrl: pngDataUrl(32, 32, 40),
      originalName: "second.png",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
      expect(warningCodes(result)).toContain("storage-quota-exceeded");
    }
    expect(h.adapter.map.size).toBe(1);
    expect(h.adapter.map.has(first.logoId!)).toBe(true);
    expect(h.adapter.map.has(uuid(5002))).toBe(false);
    const stored = JSON.parse(
      h.storage.map.get(cardKey(cardId)) ?? "null",
    ) as CardRecord;
    expect(stored.logoId).toBe(first.logoId);
    expect(stored.updatedAt).toBe(NOW);
  });

  // covers: AC-10
  it("returns card_not_found when attaching to an unknown card", async () => {
    const h = setup();
    unwrap(await h.api.hydrate());
    const result = await h.api.attachLogo(CARD_B_ID, {
      dataUrl: pngDataUrl(),
      originalName: "ada.png",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("card_not_found");
    }
  });
});

describe("subscribe", () => {
  // covers: AC-11
  it("forwards only matching storage events and does not mutate the library", async () => {
    const storage = new MockStorage();
    const target = new FakeEventTarget();
    const h = setup({ storage, eventTarget: target });
    const hydrated = unwrap(await h.api.hydrate());
    const indexBefore = storage.map.get(LIBRARY_INDEX_KEY);
    const cardBefore = storage.map.get(cardKey(hydrated.activeCard.id));

    const events: Array<{ key: string | null; kind: string }> = [];
    const unsubscribe = h.api.subscribe((event) => events.push(event));
    expect(target.listenerCount).toBe(1);

    target.emit({ key: LIBRARY_INDEX_KEY, storageArea: storage });
    target.emit({ key: cardKey(CARD_A_ID), storageArea: storage });
    target.emit({
      key: `${STORAGE_KEY_PREFIX}unrelated`,
      storageArea: storage,
    });
    target.emit({ key: LIBRARY_INDEX_KEY, storageArea: new MockStorage() });

    const remoteCard: CardRecord = {
      ...hydrated.activeCard,
      fullName: "Remote Edit",
    };
    storage.map.set(cardKey(remoteCard.id), JSON.stringify(remoteCard));
    target.emit({ key: cardKey(remoteCard.id), storageArea: storage });
    target.emit({ key: null, storageArea: storage });

    expect(events).toEqual([
      { key: LIBRARY_INDEX_KEY, kind: "index" },
      { key: cardKey(CARD_A_ID), kind: "card" },
      { key: cardKey(remoteCard.id), kind: "card" },
      { key: null, kind: "cleared" },
    ]);
    expect(storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(storage.map.get(cardKey(remoteCard.id))).toBe(
      JSON.stringify(remoteCard),
    );
    expect(cardBefore).toContain('"fullName":""');

    const reloaded = unwrap(await h.api.hydrate());
    expect(reloaded.activeCard.fullName).toBe("Remote Edit");

    unsubscribe();
    expect(target.listenerCount).toBe(0);
    target.emit({ key: LIBRARY_INDEX_KEY, storageArea: storage });
    expect(events).toHaveLength(4);
  });
});

describe("exportBackup", () => {
  // covers: AC-7
  it("exports the library with referenced logos and matching metadata", async () => {
    const h = setup();
    const cardA = makeCardRecord({
      id: CARD_A_ID,
      label: "Work",
      fullName: "Ada Lovelace",
      logoId: LOGO_A_ID,
    });
    const cardB = makeCardRecord({
      id: CARD_B_ID,
      fullName: "Grace Hopper",
      logoId: null,
    });
    const logoA = makeLogoRecord({ id: LOGO_A_ID, originalName: "ada.png" });
    seedLibrary(h, [cardA, cardB], {
      activeCardId: CARD_A_ID,
      exportLayout: "a4-grid",
    });
    h.adapter.map.set(LOGO_A_ID, logoA);
    h.setNow(NOW);

    const result = await h.api.exportBackup();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.warnings).toEqual([]);
    expect(result.data.filename).toBe(
      "qr-visiting-card-library-2026-01-02.json",
    );
    expect(result.data.byteSize).toBe(
      Buffer.byteLength(result.data.json, "utf8"),
    );
    expect(JSON.parse(result.data.json)).toEqual({
      format: BACKUP_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      scope: "library",
      exportedAt: NOW,
      includesLogos: true,
      exportLayout: "a4-grid",
      cards: [cardA, cardB],
      logos: [logoA],
    });
  });

  // covers: AC-7
  it("exports a single card with a slugged name and a custom timestamp", async () => {
    const h = setup();
    const cardB = makeCardRecord({
      id: CARD_B_ID,
      label: "",
      fullName: "Grace Hopper",
      logoId: null,
    });
    seedLibrary(h, [makeCardRecord({ id: CARD_A_ID }), cardB], {
      exportLayout: "a4-grid",
    });

    const result = await h.api.exportBackup({
      scope: "card",
      cardId: CARD_B_ID,
      now: "2026-07-08T09:10:11.000Z",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.filename).toBe(
      "qr-visiting-card-grace-hopper-2026-07-08.json",
    );
    expect(result.warnings).toEqual([]);
    const envelope = JSON.parse(result.data.json) as BackupEnvelope;
    expect(envelope.scope).toBe("card");
    expect(envelope.exportedAt).toBe("2026-07-08T09:10:11.000Z");
    expect(envelope.cards).toEqual([cardB]);
    expect(envelope.logos).toEqual([]);
    expect("exportLayout" in envelope).toBe(false);
  });

  // covers: AC-7
  it("omits logos and clears logoId when includesLogos is false", async () => {
    const h = setup();
    const cardA = makeCardRecord({ id: CARD_A_ID, logoId: LOGO_A_ID });
    seedLibrary(h, [cardA]);
    h.adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));

    const result = await h.api.exportBackup({ includesLogos: false });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.warnings).toEqual([]);
    const envelope = JSON.parse(result.data.json) as BackupEnvelope;
    expect(envelope.includesLogos).toBe(false);
    expect(envelope.logos).toEqual([]);
    expect(envelope.exportLayout).toBe("single");
    expect(envelope.cards[0]!.logoId).toBeNull();
  });

  // covers: AC-7
  it("fails with missing_referenced_logo unless logos are omitted", async () => {
    const h = setup();
    seedLibrary(h, [
      makeCardRecord({ id: CARD_A_ID, logoId: DANGLING_LOGO_ID }),
    ]);

    const withLogos = await h.api.exportBackup({
      scope: "card",
      cardId: CARD_A_ID,
    });
    expect(withLogos.ok).toBe(false);
    if (!withLogos.ok) {
      expect(withLogos.error.code).toBe("missing_referenced_logo");
    }

    const withoutLogos = await h.api.exportBackup({
      scope: "card",
      cardId: CARD_A_ID,
      includesLogos: false,
    });
    expect(withoutLogos.ok).toBe(true);
    if (withoutLogos.ok) {
      const envelope = JSON.parse(withoutLogos.data.json) as BackupEnvelope;
      expect(envelope.cards[0]!.logoId).toBeNull();
      expect(envelope.logos).toEqual([]);
    }

    const missing = await h.api.exportBackup({
      scope: "card",
      cardId: CARD_B_ID,
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.error.code).toBe("card_not_found");
    }
  });
});

describe("restoreBackup merge", () => {
  // covers: AC-8
  it("merges with fresh ids, preserves createdAt and the existing active card and layout", async () => {
    const adapter = new MemoryKeyVal();
    const h = setup({ adapter });
    const existing = makeCardRecord({
      id: CARD_A_ID,
      fullName: "Existing",
    });
    seedLibrary(h, [existing], {
      activeCardId: CARD_A_ID,
      exportLayout: "a4-grid",
    });
    h.setNow(LATER);

    const backupCreatedAt = "2025-05-05T05:05:05.000Z";
    const backupLogo = makeLogoRecord({
      id: LOGO_C_ID,
      originalName: "imported.png",
      createdAt: backupCreatedAt,
    });
    const backupCard = makeCardRecord({
      id: CARD_C_ID,
      fullName: "Imported Ada",
      logoId: LOGO_C_ID,
      createdAt: backupCreatedAt,
      updatedAt: backupCreatedAt,
    });
    const envelope = makeEnvelope({
      cards: [backupCard],
      logos: [backupLogo],
      exportLayout: "letter-grid",
    });

    const result = await h.api.restoreBackup(JSON.stringify(envelope), "merge");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(warningCodes(result)).toEqual([]);
    const data = result.data;
    expect(data.cards).toHaveLength(2);
    expect(data.cards.find((card) => card.id === CARD_A_ID)).toEqual(existing);
    const imported = data.cards.find((card) => card.id !== CARD_A_ID)!;
    expect(imported.id).not.toBe(CARD_C_ID);
    expect(imported.fullName).toBe("Imported Ada");
    expect(imported.createdAt).toBe(backupCreatedAt);
    expect(imported.updatedAt).toBe(LATER);
    expect(imported.logoId).not.toBeNull();
    expect(imported.logoId).not.toBe(LOGO_C_ID);
    expect(data.index.cardIds).toEqual([CARD_A_ID, imported.id]);
    expect(data.index.activeCardId).toBe(CARD_A_ID);
    expect(data.index.exportLayout).toBe("a4-grid");
    expect(adapter.map.has(LOGO_C_ID)).toBe(false);
    expect(adapter.map.get(imported.logoId!)).toEqual(
      makeLogoRecord({
        id: imported.logoId!,
        originalName: "imported.png",
        createdAt: backupCreatedAt,
      }),
    );
    expect(
      JSON.parse(h.storage.map.get(cardKey(imported.id)) ?? "null"),
    ).toEqual(imported);
    expect(h.storage.map.get(cardKey(CARD_A_ID))).toBe(
      JSON.stringify(existing),
    );
  });

  // covers: AC-5, AC-8
  it("refuses a merge that would exceed the hard limit", async () => {
    const h = setup();
    const cards = Array.from({ length: 100 }, (_, index) =>
      makeCardRecord({ id: uuid(index + 1), fullName: `Card ${index}` }),
    );
    seedLibrary(h, cards);
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);

    const result = await h.api.restoreBackup(
      makeEnvelope({ cards: [makeCardRecord({ id: CARD_C_ID })] }),
      { mode: "merge" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("library_limit_exceeded");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(
      [...h.storage.map.keys()].filter((key) =>
        key.startsWith(CARD_KEY_PREFIX),
      ),
    ).toHaveLength(100);
    expect(h.adapter.map.size).toBe(0);
  });

  // covers: AC-8, AC-10
  it("rolls back newly written logos when a card write fails", async () => {
    const adapter = new MemoryKeyVal();
    const h = setup({ adapter });
    const existing = makeCardRecord({ id: CARD_A_ID, fullName: "Existing" });
    seedLibrary(h, [existing]);
    h.setNow(LATER);
    h.storage.failSet = (key) =>
      key.startsWith(CARD_KEY_PREFIX) ? quotaError() : null;

    const backupLogo = makeLogoRecord({ id: LOGO_C_ID });
    const backupCard = makeCardRecord({
      id: CARD_C_ID,
      fullName: "Imported",
      logoId: LOGO_C_ID,
    });
    const result = await h.api.restoreBackup(
      makeEnvelope({ cards: [backupCard], logos: [backupLogo] }),
      { mode: "merge" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
      expect(warningCodes(result)).toContain("storage-quota-exceeded");
    }
    expect(adapter.map.size).toBe(0);
    expect(
      [...h.storage.map.keys()].filter((key) =>
        key.startsWith(CARD_KEY_PREFIX),
      ),
    ).toEqual([cardKey(CARD_A_ID)]);
    const rawIndex = JSON.parse(
      h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
    ) as LibraryIndex;
    expect(rawIndex.cardIds).toEqual([CARD_A_ID]);
    expect(rawIndex.updatedAt).toBe(NOW);
  });
});

describe("restoreBackup replace", () => {
  // covers: AC-5, AC-6, AC-8
  it("replaces the library, resets omitted layout to single, and sweeps old data", async () => {
    const adapter = new MemoryKeyVal();
    const h = setup({ adapter });
    seedLibrary(
      h,
      [
        makeCardRecord({ id: CARD_A_ID, logoId: LOGO_A_ID }),
        makeCardRecord({ id: CARD_B_ID, logoId: LOGO_B_ID }),
      ],
      { activeCardId: CARD_A_ID, exportLayout: "a4-grid" },
    );
    adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    adapter.map.set(LOGO_B_ID, makeLogoRecord({ id: LOGO_B_ID }));
    h.setNow(LATER);

    const newCard = makeCardRecord({
      id: CARD_C_ID,
      fullName: "Restored",
      logoId: LOGO_C_ID,
    });
    const newLogo = makeLogoRecord({
      id: LOGO_C_ID,
      originalName: "restored.png",
    });
    const result = await h.api.restoreBackup(
      makeCardBackupEnvelope([newCard], [newLogo]),
      "replace",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.warnings).toEqual([]);
    const data = result.data;
    expect(data.cards).toEqual([newCard]);
    expect(data.activeCard).toEqual(newCard);
    expect(data.index).toEqual({
      schemaVersion: SCHEMA_VERSION,
      activeCardId: CARD_C_ID,
      cardIds: [CARD_C_ID],
      exportLayout: "single",
      updatedAt: LATER,
    });
    expect(data.missingLogoCardIds).toEqual([]);
    expect(data.readOnlyIndex).toBe(false);
    expect([...adapter.map.keys()].sort()).toEqual([LOGO_C_ID]);
    expect(
      [...h.storage.map.keys()]
        .filter((key) => key.startsWith(CARD_KEY_PREFIX))
        .sort(),
    ).toEqual([cardKey(CARD_C_ID)]);
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_C_ID)) ?? "null")).toEqual(
      newCard,
    );
    expect(JSON.parse(h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null")).toEqual(
      data.index,
    );
  });

  // covers: AC-8, AC-9
  it("refuses replace when the stored index has a future schema version", async () => {
    const h = setup();
    const futureIndex = {
      schemaVersion: 2,
      activeCardId: CARD_A_ID,
      cardIds: [CARD_A_ID],
      exportLayout: "single",
      updatedAt: NOW,
    };
    h.storage.map.set(LIBRARY_INDEX_KEY, JSON.stringify(futureIndex));
    h.storage.map.set(
      cardKey(CARD_A_ID),
      JSON.stringify(makeCardRecord({ id: CARD_A_ID })),
    );

    const result = await h.api.restoreBackup(
      makeEnvelope({ cards: [makeCardRecord({ id: CARD_C_ID })] }),
      { mode: "replace" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("future_schema_version");
      expect(warningCodes(result)).toContain("future-version-readonly");
    }
    expect(JSON.parse(h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null")).toEqual(
      futureIndex,
    );
    expect(h.storage.map.has(cardKey(CARD_A_ID))).toBe(true);
    expect(h.storage.map.has(cardKey(CARD_C_ID))).toBe(false);
    expect(h.adapter.map.size).toBe(0);
  });

  // covers: AC-8, AC-9
  it("refuses replace when any stored card record has a future schema version", async () => {
    const h = setup();
    seedLibrary(h, [makeCardRecord({ id: CARD_A_ID })]);
    const futureCardRaw = JSON.stringify({
      ...makeCardRecord({ id: CARD_B_ID }),
      schemaVersion: 2,
    });
    h.storage.map.set(cardKey(CARD_B_ID), futureCardRaw);
    h.adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);
    const cardABefore = h.storage.map.get(cardKey(CARD_A_ID));

    const result = await h.api.restoreBackup(
      makeEnvelope({ cards: [makeCardRecord({ id: CARD_C_ID })] }),
      { mode: "replace" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("future_schema_version");
      expect(warningCodes(result)).toContain("future-version-readonly");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(h.storage.map.get(cardKey(CARD_A_ID))).toBe(cardABefore);
    expect(h.storage.map.get(cardKey(CARD_B_ID))).toBe(futureCardRaw);
    expect(h.storage.map.has(cardKey(CARD_C_ID))).toBe(false);
    expect(h.adapter.map.has(LOGO_A_ID)).toBe(true);
  });

  // covers: AC-8, AC-10
  it("rolls back both stores when a card write fails during replace", async () => {
    const adapter = new MemoryKeyVal();
    const h = setup({ adapter });
    const oldLogoCollide = makeLogoRecord({
      id: LOGO_A_ID,
      originalName: "old.png",
    });
    const oldLogoB = makeLogoRecord({
      id: LOGO_B_ID,
      originalName: "old-b.png",
    });
    const oldCardA = makeCardRecord({
      id: CARD_A_ID,
      fullName: "Old A",
      logoId: LOGO_A_ID,
    });
    const oldCardB = makeCardRecord({
      id: CARD_B_ID,
      fullName: "Old B",
      logoId: LOGO_B_ID,
    });
    seedLibrary(h, [oldCardA, oldCardB], {
      activeCardId: CARD_A_ID,
      exportLayout: "a4-grid",
    });
    adapter.map.set(LOGO_A_ID, oldLogoCollide);
    adapter.map.set(LOGO_B_ID, oldLogoB);
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);

    const backupLogoCollide = makeLogoRecord({
      id: LOGO_A_ID,
      originalName: "new.png",
    });
    const backupLogoNew = makeLogoRecord({
      id: LOGO_C_ID,
      originalName: "new-c.png",
    });
    const backupCardC = makeCardRecord({
      id: CARD_C_ID,
      fullName: "New C",
      logoId: LOGO_A_ID,
    });
    const backupCardD = makeCardRecord({
      id: CARD_D_ID,
      fullName: "New D",
      logoId: LOGO_C_ID,
    });
    h.setNow(LATER);
    h.storage.failSet = (key) =>
      key === cardKey(CARD_D_ID) ? quotaError() : null;

    const result = await h.api.restoreBackup(
      makeEnvelope({
        cards: [backupCardC, backupCardD],
        logos: [backupLogoCollide, backupLogoNew],
      }),
      { mode: "replace" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
      expect(warningCodes(result)).toContain("storage-quota-exceeded");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(
      [...h.storage.map.keys()]
        .filter((key) => key.startsWith(CARD_KEY_PREFIX))
        .sort(),
    ).toEqual([cardKey(CARD_A_ID), cardKey(CARD_B_ID)].sort());
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_A_ID)) ?? "null")).toEqual(
      oldCardA,
    );
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_B_ID)) ?? "null")).toEqual(
      oldCardB,
    );
    expect(adapter.map.get(LOGO_A_ID)).toEqual(oldLogoCollide);
    expect(adapter.map.get(LOGO_B_ID)).toEqual(oldLogoB);
    expect(adapter.map.has(LOGO_C_ID)).toBe(false);
    expect(adapter.map.size).toBe(2);
  });

  // covers: AC-8, AC-10
  it("rolls back overwritten cards and logos when the index write fails", async () => {
    const adapter = new MemoryKeyVal();
    const h = setup({ adapter });
    const oldLogoCollide = makeLogoRecord({
      id: LOGO_A_ID,
      originalName: "old.png",
    });
    const oldLogoB = makeLogoRecord({
      id: LOGO_B_ID,
      originalName: "old-b.png",
    });
    const oldCardA = makeCardRecord({
      id: CARD_A_ID,
      fullName: "Old A",
      logoId: LOGO_A_ID,
    });
    const oldCardB = makeCardRecord({
      id: CARD_B_ID,
      fullName: "Old B",
      logoId: LOGO_B_ID,
    });
    seedLibrary(h, [oldCardA, oldCardB], {
      activeCardId: CARD_A_ID,
      exportLayout: "a4-grid",
    });
    adapter.map.set(LOGO_A_ID, oldLogoCollide);
    adapter.map.set(LOGO_B_ID, oldLogoB);
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);

    const backupLogoCollide = makeLogoRecord({
      id: LOGO_A_ID,
      originalName: "new.png",
    });
    const backupLogoNew = makeLogoRecord({
      id: LOGO_C_ID,
      originalName: "new-c.png",
    });
    const backupCardA = makeCardRecord({
      id: CARD_A_ID,
      fullName: "Replaced A",
      logoId: LOGO_A_ID,
    });
    const backupCardD = makeCardRecord({
      id: CARD_D_ID,
      fullName: "New D",
      logoId: LOGO_C_ID,
    });
    h.setNow(LATER);
    h.storage.failSet = (key) =>
      key === LIBRARY_INDEX_KEY ? quotaError() : null;

    const result = await h.api.restoreBackup(
      makeEnvelope({
        cards: [backupCardA, backupCardD],
        logos: [backupLogoCollide, backupLogoNew],
      }),
      { mode: "replace" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(
      [...h.storage.map.keys()]
        .filter((key) => key.startsWith(CARD_KEY_PREFIX))
        .sort(),
    ).toEqual([cardKey(CARD_A_ID), cardKey(CARD_B_ID)].sort());
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_A_ID)) ?? "null")).toEqual(
      oldCardA,
    );
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_B_ID)) ?? "null")).toEqual(
      oldCardB,
    );
    expect(adapter.map.get(LOGO_A_ID)).toEqual(oldLogoCollide);
    expect(adapter.map.get(LOGO_B_ID)).toEqual(oldLogoB);
    expect(adapter.map.has(LOGO_C_ID)).toBe(false);
    expect(adapter.map.size).toBe(2);
  });

  // covers: AC-7, AC-8
  it("rejects an invalid backup without mutating either store", async () => {
    const adapter = new MemoryKeyVal();
    const h = setup({ adapter });
    seedLibrary(h, [makeCardRecord({ id: CARD_A_ID })]);
    adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);
    const cardBefore = h.storage.map.get(cardKey(CARD_A_ID));

    const missingLogo = await h.api.restoreBackup(
      makeEnvelope({
        cards: [makeCardRecord({ id: CARD_C_ID, logoId: LOGO_C_ID })],
        logos: [],
      }),
      { mode: "replace" },
    );
    expect(missingLogo.ok).toBe(false);
    if (!missingLogo.ok) {
      expect(missingLogo.error.code).toBe("missing_logo");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(h.storage.map.get(cardKey(CARD_A_ID))).toBe(cardBefore);
    expect(adapter.map.has(LOGO_A_ID)).toBe(true);
    expect(adapter.map.size).toBe(1);

    const invalidJson = await h.api.restoreBackup("{not json", {
      mode: "merge",
    });
    expect(invalidJson.ok).toBe(false);
    if (!invalidJson.ok) {
      expect(invalidJson.error.code).toBe("invalid_json");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(h.storage.map.get(cardKey(CARD_A_ID))).toBe(cardBefore);
    expect(adapter.map.size).toBe(1);
  });
});

describe("additional contract coverage", () => {
  it("recovers orphan cards when the index is missing and strips unknown fields", async () => {
    // covers: AC-9
    const h = setup();
    const late = {
      ...makeCardRecord({
        id: CARD_A_ID,
        createdAt: "2026-02-01T00:00:00.000Z",
        updatedAt: "2026-02-01T00:00:00.000Z",
      }),
      extraCard: "drop me",
    };
    const early = {
      ...makeCardRecord({
        id: CARD_B_ID,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
      extraCard: "drop me",
    };
    h.storage.map.set(cardKey(CARD_A_ID), JSON.stringify(late));
    h.storage.map.set(cardKey(CARD_B_ID), JSON.stringify(early));

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards.map((card) => card.id)).toEqual([
      CARD_B_ID,
      CARD_A_ID,
    ]);
    expect("extraCard" in result.data.cards[0]!).toBe(false);
    expect(warningCodes(result)).toContain("recovered-orphan-cards");
    const storedIndex = JSON.parse(
      h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null",
    ) as LibraryIndex;
    expect(storedIndex.cardIds).toEqual([CARD_B_ID, CARD_A_ID]);
    expect(storedIndex.activeCardId).toBe(CARD_B_ID);
    expect(storedIndex.updatedAt).toBe(NOW);
  });

  it("seeds and persists a fresh default only when no valid cards survive", async () => {
    // covers: AC-9, AC-10
    const h = setup();
    h.storage.map.set(cardKey(CARD_A_ID), "{bad card");
    h.storage.map.set(
      cardKey(CARD_B_ID),
      JSON.stringify({
        ...makeCardRecord({ id: CARD_B_ID }),
        schemaVersion: 2,
      }),
    );

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards).toHaveLength(1);
    const fresh = result.data.cards[0]!;
    expect(fresh.id).toBe(uuid(5000));
    expect(fresh.templateId).toBe("minimal-light");
    expect(fresh.id).not.toBe(CARD_A_ID);
    expect(fresh.id).not.toBe(CARD_B_ID);
    expect(h.storage.map.has(cardKey(fresh.id))).toBe(true);
    expect(JSON.parse(h.storage.map.get(LIBRARY_INDEX_KEY) ?? "null")).toEqual(
      result.data.index,
    );
    expect(warningCodes(result)).toContain("corrupt-entry-isolated");
    expect(warningCodes(result)).toContain("future-version-readonly");
    expect(result.data.quarantinedRaw[cardKey(CARD_A_ID)]).toBe("{bad card");
  });

  it("strips unknown fields from stored version 1 index and card records", async () => {
    // covers: AC-9
    const h = setup();
    const card = makeCardRecord({ id: CARD_A_ID });
    h.storage.map.set(
      cardKey(CARD_A_ID),
      JSON.stringify({ ...card, legacyField: "drop me" }),
    );
    h.storage.map.set(
      LIBRARY_INDEX_KEY,
      JSON.stringify({
        schemaVersion: SCHEMA_VERSION,
        activeCardId: CARD_A_ID,
        cardIds: [CARD_A_ID],
        exportLayout: "single",
        updatedAt: NOW,
        legacyField: "drop me",
      }),
    );

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards[0]).toEqual(card);
    expect("legacyField" in result.data.cards[0]!).toBe(false);
    expect("legacyField" in result.data.index).toBe(false);
    expect(result.data.index).toEqual({
      schemaVersion: SCHEMA_VERSION,
      activeCardId: CARD_A_ID,
      cardIds: [CARD_A_ID],
      exportLayout: "single",
      updatedAt: NOW,
    });
  });

  it("reports unreadable and future logos as missing during hydrate", async () => {
    // covers: AC-9, AC-10
    const h = setup();
    const cardA = makeCardRecord({ id: CARD_A_ID, logoId: LOGO_A_ID });
    const cardB = makeCardRecord({ id: CARD_B_ID, logoId: LOGO_B_ID });
    seedLibrary(h, [cardA, cardB]);
    h.adapter.map.set(LOGO_A_ID, {
      ...makeLogoRecord({ id: LOGO_A_ID }),
      schemaVersion: 2,
    });
    h.adapter.map.set(LOGO_B_ID, {
      ...makeLogoRecord({ id: LOGO_B_ID }),
      width: 0,
    });

    const result = await h.api.hydrate();
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards.map((card) => card.id)).toEqual([
      CARD_A_ID,
      CARD_B_ID,
    ]);
    expect(result.data.missingLogoCardIds).toEqual([CARD_A_ID, CARD_B_ID]);
    expect(warningCodes(result)).toContain("missing-logo");
    expect(warningCodes(result)).toContain("future-version-readonly");
    expect(h.adapter.map.has(LOGO_A_ID)).toBe(true);
    expect(h.adapter.map.has(LOGO_B_ID)).toBe(true);
  });

  it("preserves prior card and logo when saving or resetting hits quota", async () => {
    // covers: AC-5, AC-10
    const h = setup();
    const cardA = makeCardRecord({ id: CARD_A_ID, logoId: LOGO_A_ID });
    seedLibrary(h, [cardA]);
    h.adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    h.storage.failSet = (key) =>
      key === cardKey(CARD_A_ID) ? quotaError() : null;

    const saved = await h.api.saveCard(CARD_A_ID, { fullName: "Changed" });
    expect(saved.ok).toBe(false);
    if (!saved.ok) {
      expect(saved.error.code).toBe("storage_quota_exceeded");
      expect(warningCodes(saved)).toContain("storage-quota-exceeded");
    }
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_A_ID)) ?? "null")).toEqual(
      cardA,
    );

    const reset = await h.api.resetCard(CARD_A_ID);
    expect(reset.ok).toBe(false);
    if (!reset.ok) {
      expect(reset.error.code).toBe("storage_quota_exceeded");
    }
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_A_ID)) ?? "null")).toEqual(
      cardA,
    );
    expect(h.adapter.map.has(LOGO_A_ID)).toBe(true);
  });

  it("preserves index and card when deleting the last card cannot write its replacement", async () => {
    // covers: AC-5, AC-10
    const h = setup();
    const cardA = makeCardRecord({ id: CARD_A_ID });
    seedLibrary(h, [cardA]);
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);
    h.storage.failSet = (key) =>
      key.startsWith(CARD_KEY_PREFIX) && key !== cardKey(CARD_A_ID)
        ? quotaError()
        : null;

    const result = await h.api.deleteCard(CARD_A_ID);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(h.storage.map.has(cardKey(CARD_A_ID))).toBe(true);
    expect(
      [...h.storage.map.keys()].filter((key) =>
        key.startsWith(CARD_KEY_PREFIX),
      ),
    ).toEqual([cardKey(CARD_A_ID)]);
  });

  it("rolls back a newly created card when the index write hits quota", async () => {
    // covers: AC-5, AC-10
    const h = setup();
    const cardA = makeCardRecord({ id: CARD_A_ID });
    seedLibrary(h, [cardA]);
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);
    h.storage.failSet = (key) =>
      key === LIBRARY_INDEX_KEY ? quotaError() : null;

    const result = await h.api.createCard({ fullName: "New Card" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(
      [...h.storage.map.keys()].filter((key) =>
        key.startsWith(CARD_KEY_PREFIX),
      ),
    ).toEqual([cardKey(CARD_A_ID)]);
  });

  it("preserves the prior logo and card when clearing a logo hits quota", async () => {
    // covers: AC-10
    const h = setup();
    const cardA = makeCardRecord({ id: CARD_A_ID, logoId: LOGO_A_ID });
    seedLibrary(h, [cardA]);
    const logoA = makeLogoRecord({ id: LOGO_A_ID });
    h.adapter.map.set(LOGO_A_ID, logoA);
    h.storage.failSet = (key) =>
      key === cardKey(CARD_A_ID) ? quotaError() : null;

    const result = await h.api.clearLogo(CARD_A_ID);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
    }
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_A_ID)) ?? "null")).toEqual(
      cardA,
    );
    expect(h.adapter.map.get(LOGO_A_ID)).toEqual(logoA);
  });

  it("keeps the updated card with a warning when deleting the old logo fails", async () => {
    // covers: AC-6, AC-10
    const h = setup();
    const cardA = makeCardRecord({ id: CARD_A_ID, logoId: LOGO_A_ID });
    seedLibrary(h, [cardA]);
    h.adapter.map.set(LOGO_A_ID, makeLogoRecord({ id: LOGO_A_ID }));
    h.adapter.failDel = (key) => (key === LOGO_A_ID ? quotaError() : null);
    h.setNow(LATER);

    const result = await h.api.attachLogo(CARD_A_ID, {
      dataUrl: pngDataUrl(32, 32, 64),
      originalName: "new.png",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.logoId).toBe(uuid(5000));
    expect(warningCodes(result)).toContain("storage-quota-exceeded");
    expect(h.adapter.map.has(LOGO_A_ID)).toBe(true);
    expect(h.adapter.map.has(result.data.logoId!)).toBe(true);
  });

  it("preserves a dangling logo id when dismissing the warning hits quota", async () => {
    // covers: AC-10
    const h = setup();
    const cardA = makeCardRecord({
      id: CARD_A_ID,
      logoId: DANGLING_LOGO_ID,
    });
    seedLibrary(h, [cardA]);
    h.storage.failSet = (key) =>
      key === cardKey(CARD_A_ID) ? quotaError() : null;

    const result = await h.api.dismissMissingLogo(CARD_A_ID);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
    }
    expect(JSON.parse(h.storage.map.get(cardKey(CARD_A_ID)) ?? "null")).toEqual(
      cardA,
    );
  });

  it("does not echo raw logo data in attach validation errors", async () => {
    // covers: AC-12
    const h = setup();
    seedLibrary(h, [makeCardRecord({ id: CARD_A_ID })]);
    const secret = "data:image/png;base64,U0VDUkVUREFUQQ==";
    const result = await h.api.attachLogo(CARD_A_ID, {
      dataUrl: secret,
      originalName: "secret-name.png",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("logo_invalid");
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain(secret);
      expect(serialized).not.toContain("U0VDUkVUREFUQQ==");
      expect(serialized).not.toContain("secret-name.png");
    }
    expect(
      JSON.parse(h.storage.map.get(cardKey(CARD_A_ID)) ?? "null").logoId,
    ).toBeNull();
  });

  it("warns at the soft limit for saving, activation, layout, and already-cleared logos", async () => {
    // covers: AC-5
    const h = setup();
    const cards = Array.from({ length: 50 }, (_, index) =>
      makeCardRecord({ id: uuid(index + 1), fullName: `Card ${index}` }),
    );
    seedLibrary(h, cards);
    const first = cards[0]!;

    for (const result of [
      await h.api.saveCard(first.id, { note: "updated" }),
      await h.api.setActiveCard(first.id),
      await h.api.setExportLayout("a4-grid"),
      await h.api.clearLogo(first.id),
    ]) {
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(warningCodes(result)).toContain("library-soft-limit");
      }
    }
  });

  it("rolls back merged cards and logos when the index write fails", async () => {
    // covers: AC-8, AC-10
    const h = setup();
    const existing = makeCardRecord({ id: CARD_A_ID });
    seedLibrary(h, [existing]);
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);
    h.setNow(LATER);
    h.storage.failSet = (key) =>
      key === LIBRARY_INDEX_KEY ? quotaError() : null;

    const backupLogo = makeLogoRecord({ id: LOGO_C_ID });
    const backupCard = makeCardRecord({
      id: CARD_C_ID,
      logoId: LOGO_C_ID,
    });
    const result = await h.api.restoreBackup(
      makeEnvelope({ cards: [backupCard], logos: [backupLogo] }),
      { mode: "merge" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
      expect(warningCodes(result)).toContain("storage-quota-exceeded");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(
      [...h.storage.map.keys()].filter((key) =>
        key.startsWith(CARD_KEY_PREFIX),
      ),
    ).toEqual([cardKey(CARD_A_ID)]);
    expect(h.adapter.map.size).toBe(0);
  });

  it("merges into an empty store using backup layout and first inserted card as active", async () => {
    // covers: AC-8
    const h = setup();
    h.setNow(LATER);
    const cardA = makeCardRecord({ id: CARD_A_ID, fullName: "First" });
    const cardB = makeCardRecord({ id: CARD_B_ID, fullName: "Second" });
    const result = await h.api.restoreBackup(
      makeEnvelope({
        cards: [cardA, cardB],
        exportLayout: "letter-grid",
      }),
      { mode: "merge" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards).toHaveLength(2);
    expect(result.data.cards[0]!.fullName).toBe("First");
    expect(result.data.cards[1]!.fullName).toBe("Second");
    expect(result.data.index.cardIds).toEqual(
      result.data.cards.map((card) => card.id),
    );
    expect(result.data.index.activeCardId).toBe(result.data.cards[0]!.id);
    expect(result.data.index.exportLayout).toBe("letter-grid");
    expect(result.data.cards[0]!.createdAt).toBe(cardA.createdAt);
    expect(result.data.cards[0]!.updatedAt).toBe(LATER);
  });

  it("rolls back replace when a logo write hits quota", async () => {
    // covers: AC-8, AC-10
    const h = setup();
    const oldCard = makeCardRecord({ id: CARD_A_ID, logoId: LOGO_A_ID });
    seedLibrary(h, [oldCard], {
      activeCardId: CARD_A_ID,
      exportLayout: "a4-grid",
    });
    const oldLogo = makeLogoRecord({ id: LOGO_A_ID });
    h.adapter.map.set(LOGO_A_ID, oldLogo);
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);
    h.adapter.failSet = (key) => (key === LOGO_C_ID ? quotaError() : null);

    const backupCard = makeCardRecord({ id: CARD_C_ID, logoId: LOGO_C_ID });
    const backupLogo = makeLogoRecord({ id: LOGO_C_ID });
    const result = await h.api.restoreBackup(
      makeEnvelope({ cards: [backupCard], logos: [backupLogo] }),
      { mode: "replace" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(h.storage.map.has(cardKey(CARD_A_ID))).toBe(true);
    expect(h.storage.map.has(cardKey(CARD_C_ID))).toBe(false);
    expect(h.adapter.map.get(LOGO_A_ID)).toEqual(oldLogo);
    expect(h.adapter.map.has(LOGO_C_ID)).toBe(false);
  });

  it("refuses replace when any stored logo has a future schema version", async () => {
    // covers: AC-8, AC-9
    const h = setup();
    seedLibrary(h, [makeCardRecord({ id: CARD_A_ID })]);
    h.adapter.map.set(LOGO_A_ID, {
      ...makeLogoRecord({ id: LOGO_A_ID }),
      schemaVersion: 2,
    });
    const indexBefore = h.storage.map.get(LIBRARY_INDEX_KEY);

    const result = await h.api.restoreBackup(
      makeEnvelope({ cards: [makeCardRecord({ id: CARD_C_ID })] }),
      { mode: "replace" },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("future_schema_version");
      expect(warningCodes(result)).toContain("future-version-readonly");
    }
    expect(h.storage.map.get(LIBRARY_INDEX_KEY)).toBe(indexBefore);
    expect(h.storage.map.has(cardKey(CARD_A_ID))).toBe(true);
    expect(h.storage.map.has(cardKey(CARD_C_ID))).toBe(false);
    expect(h.adapter.map.has(LOGO_A_ID)).toBe(true);
  });

  it("keeps backup order and activates the first imported card on replace", async () => {
    // covers: AC-8
    const h = setup();
    h.setNow(LATER);
    const cardA = makeCardRecord({ id: CARD_A_ID, fullName: "Restored A" });
    const cardB = makeCardRecord({ id: CARD_B_ID, fullName: "Restored B" });
    const result = await h.api.restoreBackup(
      makeEnvelope({
        cards: [cardA, cardB],
        exportLayout: "a4-grid",
      }),
      { mode: "replace" },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.cards.map((card) => card.id)).toEqual([
      CARD_A_ID,
      CARD_B_ID,
    ]);
    expect(result.data.index).toEqual({
      schemaVersion: SCHEMA_VERSION,
      activeCardId: CARD_A_ID,
      cardIds: [CARD_A_ID, CARD_B_ID],
      exportLayout: "a4-grid",
      updatedAt: LATER,
    });
    expect(result.data.activeCard.id).toBe(CARD_A_ID);
  });
});
