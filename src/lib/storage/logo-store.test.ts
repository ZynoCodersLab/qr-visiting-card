import "fake-indexeddb/auto";
import { afterEach, describe, expect, it } from "vitest";
import { createLogoStore, type KeyValStore } from "@/lib/storage/logo-store";
import type { LogoRecord } from "@/lib/schema";

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const NOW = "2026-01-02T03:04:05.000Z";

class MemoryKeyValStore implements KeyValStore {
  readonly map = new Map<string, unknown>();
  failSet: ((key: string, value: unknown) => unknown) | null = null;
  failGet: ((key: string) => unknown) | null = null;
  failDel: ((key: string) => unknown) | null = null;
  failKeys: (() => unknown) | null = null;
  failClear: (() => unknown) | null = null;
  deleteCalls = 0;
  clearCalls = 0;

  async get(key: string): Promise<unknown> {
    if (this.failGet) {
      const error = this.failGet(key);
      if (error) {
        throw error;
      }
    }
    return this.map.get(key);
  }

  async set(key: string, value: unknown): Promise<void> {
    if (this.failSet) {
      const error = this.failSet(key, value);
      if (error) {
        throw error;
      }
    }
    this.map.set(key, value);
  }

  async del(key: string): Promise<void> {
    this.deleteCalls += 1;
    if (this.failDel) {
      const error = this.failDel(key);
      if (error) {
        throw error;
      }
    }
    this.map.delete(key);
  }

  async keys(): Promise<unknown[]> {
    if (this.failKeys) {
      const error = this.failKeys();
      if (error) {
        throw error;
      }
    }
    return [...this.map.keys()];
  }

  async clear(): Promise<void> {
    this.clearCalls += 1;
    if (this.failClear) {
      const error = this.failClear();
      if (error) {
        throw error;
      }
    }
    this.map.clear();
  }
}

function makeLogo(overrides: Partial<LogoRecord> = {}): LogoRecord {
  return {
    schemaVersion: 1,
    id: ID_A,
    dataUrl: "data:image/png;base64,AAAA",
    mimeType: "image/png",
    width: 32,
    height: 32,
    byteSize: 3,
    originalName: "logo.png",
    createdAt: NOW,
    ...overrides,
  };
}

function quotaError(): Error {
  return Object.assign(new Error("quota"), { name: "QuotaExceededError" });
}

function blockedError(): Error {
  return Object.assign(new Error("blocked"), { name: "SecurityError" });
}

describe("createLogoStore with the default IndexedDB adapter", () => {
  afterEach(async () => {
    await createLogoStore().clearLogos();
  });

  // covers: AC-4, AC-6
  it("stores, lists, reads, deletes, and clears logo records", async () => {
    const store = createLogoStore();
    expect(store.isUsingMemoryFallback()).toBe(false);
    await store.clearLogos();

    const logoA = makeLogo();
    const logoB = makeLogo({ id: ID_B, originalName: "second.png" });
    expect(await store.putLogo(logoA)).toEqual({
      ok: true,
      data: undefined,
      warnings: [],
    });
    expect(await store.putLogo(logoB)).toEqual({
      ok: true,
      data: undefined,
      warnings: [],
    });

    expect(await store.getLogo(ID_A)).toEqual({
      ok: true,
      data: logoA,
      warnings: [],
    });
    const ids = await store.listLogoIds();
    expect(ids.ok).toBe(true);
    if (ids.ok) {
      expect(ids.data).toEqual([ID_A, ID_B]);
    }

    const freshStore = createLogoStore();
    expect(await freshStore.getLogo(ID_B)).toEqual({
      ok: true,
      data: logoB,
      warnings: [],
    });

    expect((await store.deleteLogo(ID_A)).ok).toBe(true);
    expect(await store.getLogo(ID_A)).toEqual({
      ok: true,
      data: null,
      warnings: [],
    });
    const afterDelete = await store.listLogoIds();
    expect(afterDelete.ok && afterDelete.data).toEqual([ID_B]);

    expect((await store.clearLogos()).ok).toBe(true);
    const afterClear = await store.listLogoIds();
    expect(afterClear.ok && afterClear.data).toEqual([]);
  });

  // covers: AC-4, AC-6
  it("filters non-string keys returned by keys()", async () => {
    const adapter = new MemoryKeyValStore();
    adapter.map.set(ID_A, makeLogo());
    (adapter.map as Map<unknown, unknown>).set(42, makeLogo({ id: ID_B }));
    adapter.keys = async () => [ID_A, 42, null, { bad: true }];
    const store = createLogoStore(adapter);
    const result = await store.listLogoIds();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual([ID_A]);
    }
  });
});

describe("createLogoStore with an injected adapter", () => {
  // covers: AC-6
  it("validates records on put and read", async () => {
    const adapter = new MemoryKeyValStore();
    const store = createLogoStore(adapter);

    const invalid = await store.putLogo({
      ...makeLogo(),
      mimeType: "image/jpeg" as "image/png",
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      expect(invalid.error.code).toBe("corrupt_entry");
    }

    adapter.map.set(ID_A, { ...makeLogo(), width: 0 });
    const corrupt = await store.getLogo(ID_A);
    expect(corrupt.ok).toBe(false);
    if (!corrupt.ok) {
      expect(corrupt.error.code).toBe("corrupt_entry");
    }

    adapter.map.set(ID_A, makeLogo({ id: ID_B }));
    const mismatched = await store.getLogo(ID_A);
    expect(mismatched.ok).toBe(false);
    if (!mismatched.ok) {
      expect(mismatched.error.code).toBe("corrupt_entry");
    }
  });

  // covers: AC-9
  it("refuses to read, overwrite, delete, or clear future version records", async () => {
    const adapter = new MemoryKeyValStore();
    const future = { ...makeLogo(), schemaVersion: 2 };
    adapter.map.set(ID_A, future);
    const store = createLogoStore(adapter);

    const read = await store.getLogo(ID_A);
    expect(read.ok).toBe(false);
    if (!read.ok) {
      expect(read.error.code).toBe("future_schema_version");
      expect(read.warnings.map((item) => item.code)).toContain(
        "future-version-readonly",
      );
    }

    const put = await store.putLogo(makeLogo());
    expect(put.ok).toBe(false);
    if (!put.ok) {
      expect(put.error.code).toBe("future_schema_version");
    }
    expect(adapter.map.get(ID_A)).toEqual(future);

    const removed = await store.deleteLogo(ID_A);
    expect(removed.ok).toBe(false);
    if (!removed.ok) {
      expect(removed.error.code).toBe("future_schema_version");
    }
    expect(adapter.map.has(ID_A)).toBe(true);

    const cleared = await store.clearLogos();
    expect(cleared.ok).toBe(false);
    if (!cleared.ok) {
      expect(cleared.error.code).toBe("future_schema_version");
    }
    expect(adapter.map.has(ID_A)).toBe(true);
  });

  // covers: AC-10
  it("preserves existing records and returns a quota warning when a write fails", async () => {
    const adapter = new MemoryKeyValStore();
    const store = createLogoStore(adapter);
    const original = makeLogo();
    await store.putLogo(original);

    adapter.failSet = () => quotaError();
    const result = await store.putLogo({
      ...original,
      originalName: "replacement.png",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("storage_quota_exceeded");
      expect(result.warnings.map((item) => item.code)).toContain(
        "storage-quota-exceeded",
      );
    }
    expect(adapter.map.get(ID_A)).toEqual(original);
    expect(store.isUsingMemoryFallback()).toBe(false);
  });

  // covers: AC-10
  it("falls back to memory when IndexedDB throws", async () => {
    const adapter = new MemoryKeyValStore();
    adapter.failGet = () => blockedError();
    const store = createLogoStore(adapter);

    const read = await store.getLogo(ID_A);
    expect(read.ok).toBe(true);
    if (read.ok) {
      expect(read.data).toBeNull();
      expect(read.warnings.map((item) => item.code)).toContain(
        "storage-unavailable",
      );
    }
    expect(store.isUsingMemoryFallback()).toBe(true);

    const logo = makeLogo();
    const put = await store.putLogo(logo);
    expect(put.ok).toBe(true);
    expect(put.warnings.map((item) => item.code)).toContain(
      "storage-unavailable",
    );
    const memoryRead = await store.getLogo(ID_A);
    expect(memoryRead.ok && memoryRead.data).toEqual(logo);
    const list = await store.listLogoIds();
    expect(list.ok && list.data).toEqual([ID_A]);
  });

  // covers: AC-10
  it("uses memory when given a null adapter", async () => {
    const store = createLogoStore(null);
    expect(store.isUsingMemoryFallback()).toBe(true);
    expect((await store.putLogo(makeLogo())).ok).toBe(true);
    const read = await store.getLogo(ID_A);
    expect(read.ok && read.data).toEqual(makeLogo());
    const list = await store.listLogoIds();
    expect(list.ok && list.data).toEqual([ID_A]);
    expect((await store.deleteLogo(ID_A)).ok).toBe(true);
    expect((await store.clearLogos()).ok).toBe(true);
  });

  it("preserves records when delete, list, or clear hit quota", async () => {
    // covers: AC-6, AC-10
    const adapter = new MemoryKeyValStore();
    const store = createLogoStore(adapter);
    const logo = makeLogo();
    await store.putLogo(logo);

    adapter.failDel = () => quotaError();
    const deleted = await store.deleteLogo(ID_A);
    expect(deleted.ok).toBe(false);
    if (!deleted.ok) {
      expect(deleted.error.code).toBe("storage_quota_exceeded");
    }
    expect(adapter.map.get(ID_A)).toEqual(logo);

    adapter.failKeys = () => quotaError();
    const listed = await store.listLogoIds();
    expect(listed.ok).toBe(false);
    if (!listed.ok) {
      expect(listed.error.code).toBe("storage_quota_exceeded");
    }
    adapter.failKeys = null;

    adapter.failClear = () => quotaError();
    const cleared = await store.clearLogos();
    expect(cleared.ok).toBe(false);
    if (!cleared.ok) {
      expect(cleared.error.code).toBe("storage_quota_exceeded");
    }
    expect(adapter.map.get(ID_A)).toEqual(logo);
    expect(store.isUsingMemoryFallback()).toBe(false);
  });

  it("ignores non-string keys when clearing and keeps memory fallback usable", async () => {
    // covers: AC-6, AC-10
    const adapter = new MemoryKeyValStore();
    adapter.map.set(ID_A, makeLogo());
    adapter.keys = async () => [ID_A, 42, null];
    const store = createLogoStore(adapter);
    const cleared = await store.clearLogos();
    expect(cleared.ok).toBe(true);
    expect(adapter.map.size).toBe(0);

    const failing = new MemoryKeyValStore();
    failing.failGet = () => blockedError();
    const fallbackStore = createLogoStore(failing);
    expect(fallbackStore.isUsingMemoryFallback()).toBe(false);
    expect((await fallbackStore.putLogo(makeLogo())).ok).toBe(true);
    expect(fallbackStore.isUsingMemoryFallback()).toBe(true);
    expect((await fallbackStore.deleteLogo(ID_A)).ok).toBe(true);
    expect((await fallbackStore.putLogo(makeLogo())).ok).toBe(true);
    expect((await fallbackStore.clearLogos()).ok).toBe(true);
    const list = await fallbackStore.listLogoIds();
    expect(list.ok && list.data).toEqual([]);
  });

  it("never echoes logo data URLs or names in validation errors", async () => {
    // covers: AC-12
    const adapter = new MemoryKeyValStore();
    const store = createLogoStore(adapter);
    const secretName = "private-logo-name-secret.png";
    const secretDataUrl = "data:image/png;base64,U0VDUkVUREFUQQ==";
    const invalid = await store.putLogo(
      makeLogo({ originalName: "a".repeat(121), dataUrl: secretDataUrl }),
    );
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) {
      const serialized = JSON.stringify(invalid);
      expect(serialized).not.toContain(secretName);
      expect(serialized).not.toContain(secretDataUrl);
      expect(serialized).not.toContain("U0VDUkVUREFUQQ==");
    }

    adapter.map.set(ID_A, {
      ...makeLogo(),
      width: 0,
      originalName: secretName,
      dataUrl: secretDataUrl,
    });
    const corrupt = await store.getLogo(ID_A);
    expect(corrupt.ok).toBe(false);
    if (!corrupt.ok) {
      const serialized = JSON.stringify(corrupt);
      expect(serialized).not.toContain(secretName);
      expect(serialized).not.toContain(secretDataUrl);
    }
  });
});
