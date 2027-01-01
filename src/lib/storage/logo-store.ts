import { clear, createStore, del, get, keys, set } from "idb-keyval";
import {
  LOGO_DB_NAME,
  LOGO_STORE_NAME,
  LogoRecordSchema,
  SCHEMA_VERSION,
  type LogoRecord,
} from "@/lib/schema";
import { err, ok, warning, type Result } from "@/lib/result";

export interface KeyValStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<unknown[]>;
  clear(): Promise<void>;
}

export type LogoStoreError =
  | "storage_unavailable"
  | "storage_quota_exceeded"
  | "corrupt_entry"
  | "future_schema_version";

export interface LogoStore {
  getLogo(id: string): Promise<Result<LogoRecord | null, LogoStoreError>>;
  putLogo(logo: LogoRecord): Promise<Result<void, LogoStoreError>>;
  deleteLogo(id: string): Promise<Result<void, LogoStoreError>>;
  listLogoIds(): Promise<Result<string[], LogoStoreError>>;
  clearLogos(): Promise<Result<void, LogoStoreError>>;
  isUsingMemoryFallback(): boolean;
}

const storageUnavailableWarning = () =>
  warning(
    "storage-unavailable",
    "Browser storage is unavailable. Changes are kept for this session only.",
  );

const quotaWarning = () =>
  warning(
    "storage-quota-exceeded",
    "Browser storage is full. Earlier saved data was kept.",
  );

const futureWarning = () =>
  warning(
    "future-version-readonly",
    "A saved entry was created by a newer version and is kept read only.",
  );

function isQuotaError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const candidate = error as { name?: unknown; code?: unknown };
  return (
    candidate.name === "QuotaExceededError" ||
    candidate.code === 22 ||
    candidate.code === 1014
  );
}

function isFutureRecord(value: unknown): boolean {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const version = (value as Record<string, unknown>).schemaVersion;
  return typeof version === "number" && version > SCHEMA_VERSION;
}

function createIdbKeyValStore(): KeyValStore {
  const store = createStore(LOGO_DB_NAME, LOGO_STORE_NAME);
  return {
    get: (key) => get(key, store),
    set: (key, value) => set(key, value, store),
    del: (key) => del(key, store),
    keys: async () => keys(store),
    clear: () => clear(store),
  };
}

type Attempt<T> =
  { kind: "value"; value: T } | { kind: "fallback" } | { kind: "quota" };

export function createLogoStore(
  injectedAdapter?: KeyValStore | null,
): LogoStore {
  let keyValStore: KeyValStore | null = null;
  let memoryFallback = false;

  if (injectedAdapter === undefined) {
    try {
      const holder = globalThis as { indexedDB?: unknown };
      if (typeof holder.indexedDB === "undefined") {
        memoryFallback = true;
      } else {
        keyValStore = createIdbKeyValStore();
      }
    } catch {
      memoryFallback = true;
    }
  } else if (injectedAdapter === null) {
    memoryFallback = true;
  } else {
    keyValStore = injectedAdapter;
  }

  const memoryLogos = new Map<string, LogoRecord>();

  async function attempt<T>(
    operation: (adapter: KeyValStore) => Promise<T>,
  ): Promise<Attempt<T>> {
    if (memoryFallback || !keyValStore) {
      return { kind: "fallback" };
    }
    try {
      return { kind: "value", value: await operation(keyValStore) };
    } catch (error) {
      if (isQuotaError(error)) {
        return { kind: "quota" };
      }
      memoryFallback = true;
      return { kind: "fallback" };
    }
  }

  function quotaFailure(): Result<never, "storage_quota_exceeded"> {
    return err(
      "storage_quota_exceeded",
      "Browser storage is full. Earlier saved data was kept.",
      { warnings: [quotaWarning()] },
    );
  }

  async function getLogo(
    id: string,
  ): Promise<Result<LogoRecord | null, LogoStoreError>> {
    const result = await attempt((adapter) => adapter.get(id));
    if (result.kind === "quota") {
      return quotaFailure();
    }
    if (result.kind === "fallback") {
      return ok(memoryLogos.get(id) ?? null, [storageUnavailableWarning()]);
    }

    const value = result.value;
    if (value === undefined) {
      return ok(null);
    }
    if (isFutureRecord(value)) {
      return err(
        "future_schema_version",
        "A saved logo was created by a newer version of the app.",
        { warnings: [futureWarning()] },
      );
    }
    const parsed = LogoRecordSchema.safeParse(value);
    if (!parsed.success || parsed.data.id !== id) {
      return err("corrupt_entry", "A saved logo could not be read.");
    }
    return ok(parsed.data);
  }

  async function putLogo(
    logo: LogoRecord,
  ): Promise<Result<void, LogoStoreError>> {
    const parsed = LogoRecordSchema.safeParse(logo);
    if (!parsed.success) {
      return err("corrupt_entry", "The logo record is not valid.");
    }
    const record = parsed.data;

    const existing = await attempt((adapter) => adapter.get(record.id));
    if (existing.kind === "quota") {
      return quotaFailure();
    }
    if (existing.kind === "fallback") {
      memoryLogos.set(record.id, record);
      return ok(undefined, [storageUnavailableWarning()]);
    }
    if (isFutureRecord(existing.value)) {
      return err(
        "future_schema_version",
        "A saved logo was created by a newer version of the app.",
        { warnings: [futureWarning()] },
      );
    }

    const written = await attempt((adapter) => adapter.set(record.id, record));
    if (written.kind === "quota") {
      return quotaFailure();
    }
    if (written.kind === "fallback") {
      memoryLogos.set(record.id, record);
      return ok(undefined, [storageUnavailableWarning()]);
    }
    return ok(undefined);
  }

  async function deleteLogo(id: string): Promise<Result<void, LogoStoreError>> {
    const existing = await attempt((adapter) => adapter.get(id));
    if (existing.kind === "quota") {
      return quotaFailure();
    }
    if (existing.kind === "fallback") {
      memoryLogos.delete(id);
      return ok(undefined, [storageUnavailableWarning()]);
    }
    if (isFutureRecord(existing.value)) {
      return err(
        "future_schema_version",
        "A saved logo was created by a newer version of the app.",
        { warnings: [futureWarning()] },
      );
    }

    const removed = await attempt((adapter) => adapter.del(id));
    if (removed.kind === "quota") {
      return quotaFailure();
    }
    if (removed.kind === "fallback") {
      memoryLogos.delete(id);
      return ok(undefined, [storageUnavailableWarning()]);
    }
    return ok(undefined);
  }

  async function listLogoIds(): Promise<Result<string[], LogoStoreError>> {
    const result = await attempt((adapter) => adapter.keys());
    if (result.kind === "quota") {
      return quotaFailure();
    }
    if (result.kind === "fallback") {
      return ok([...memoryLogos.keys()].sort(), [storageUnavailableWarning()]);
    }
    const ids = result.value
      .filter((key): key is string => typeof key === "string")
      .sort();
    return ok(ids);
  }

  async function clearLogos(): Promise<Result<void, LogoStoreError>> {
    if (memoryFallback || !keyValStore) {
      memoryLogos.clear();
      return ok(undefined, [storageUnavailableWarning()]);
    }

    const idsResult = await listLogoIds();
    if (!idsResult.ok) {
      return idsResult;
    }
    for (const id of idsResult.data) {
      const existing = await attempt((adapter) => adapter.get(id));
      if (existing.kind === "quota") {
        return quotaFailure();
      }
      if (existing.kind === "fallback") {
        memoryLogos.clear();
        return ok(undefined, [storageUnavailableWarning()]);
      }
      if (isFutureRecord(existing.value)) {
        return err(
          "future_schema_version",
          "A saved logo was created by a newer version of the app.",
          { warnings: [futureWarning()] },
        );
      }
    }

    const cleared = await attempt((adapter) => adapter.clear());
    if (cleared.kind === "quota") {
      return quotaFailure();
    }
    if (cleared.kind === "fallback") {
      memoryLogos.clear();
      return ok(undefined, [storageUnavailableWarning()]);
    }
    return ok(undefined);
  }

  return {
    getLogo,
    putLogo,
    deleteLogo,
    listLogoIds,
    clearLogos,
    isUsingMemoryFallback: () => memoryFallback,
  };
}
