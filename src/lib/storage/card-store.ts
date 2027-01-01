import { z } from "zod";
import {
  CARD_KEY_PREFIX,
  LIBRARY_INDEX_KEY,
  LibraryIndexSchema,
  CardRecordSchema,
  SCHEMA_VERSION,
  STORAGE_KEY_PREFIX,
  type CardRecord,
  type LibraryIndex,
} from "@/lib/schema";
import {
  err,
  ok,
  warning,
  type Result,
  type StorageWarning,
} from "@/lib/result";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key?(index: number): string | null;
  readonly length?: number;
}

export interface StorageEventLike {
  key: string | null;
  storageArea?: unknown;
}

export interface StorageEventTargetLike {
  addEventListener(
    type: "storage",
    listener: (event: StorageEventLike) => void,
  ): void;
  removeEventListener(
    type: "storage",
    listener: (event: StorageEventLike) => void,
  ): void;
}

export type CardStoreError =
  | "storage_unavailable"
  | "storage_quota_exceeded"
  | "corrupt_entry"
  | "future_schema_version";

export interface LibraryChangeEvent {
  key: string | null;
  kind: "index" | "card" | "cleared";
}

export interface CardStore {
  readIndex(): Result<LibraryIndex | null, CardStoreError>;
  writeIndex(index: LibraryIndex): Result<void, CardStoreError>;
  readCard(cardId: string): Result<CardRecord | null, CardStoreError>;
  writeCard(card: CardRecord): Result<void, CardStoreError>;
  removeCard(cardId: string): Result<void, CardStoreError>;
  listCardKeys(): Result<string[], CardStoreError>;
  getQuarantinedRaw(): Record<string, string>;
  subscribeLibraryChanges(
    listener: (event: LibraryChangeEvent) => void,
  ): () => void;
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

const corruptWarning = () =>
  warning(
    "corrupt-entry-isolated",
    "A saved entry could not be read and was isolated.",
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

function mergeWarnings(...groups: StorageWarning[][]): StorageWarning[] {
  const seen = new Set<string>();
  const merged: StorageWarning[] = [];
  for (const group of groups) {
    for (const item of group) {
      if (!seen.has(item.code)) {
        seen.add(item.code);
        merged.push(item);
      }
    }
  }
  return merged;
}

function readSchemaVersion(value: unknown): number | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const version = (value as Record<string, unknown>).schemaVersion;
  return typeof version === "number" ? version : undefined;
}

function resolveDefaultStorage(): StorageLike | null {
  try {
    const holder = globalThis as { localStorage?: StorageLike };
    const storage = holder.localStorage;
    if (storage && typeof storage.getItem === "function") {
      return storage;
    }
  } catch {
    // Accessing localStorage can throw SecurityError.
  }
  return null;
}

export function createCardStore(
  injectedStorage?: StorageLike | null,
  eventTarget?: StorageEventTargetLike | null,
): CardStore {
  const storage =
    injectedStorage === undefined ? resolveDefaultStorage() : injectedStorage;
  let memoryFallback = storage === null;
  const memoryMap = new Map<string, string>();
  const quarantined = new Map<string, string>();
  const trackedKeys = new Set<string>();

  function readRaw(key: string): {
    value: string | null;
    warnings: StorageWarning[];
  } {
    if (memoryFallback || storage === null) {
      return {
        value: memoryMap.get(key) ?? null,
        warnings: [storageUnavailableWarning()],
      };
    }
    try {
      return { value: storage.getItem(key), warnings: [] };
    } catch {
      memoryFallback = true;
      return {
        value: memoryMap.get(key) ?? null,
        warnings: [storageUnavailableWarning()],
      };
    }
  }

  function persistRaw(
    key: string,
    value: string,
  ): Result<void, "storage_quota_exceeded"> {
    if (memoryFallback || storage === null) {
      memoryMap.set(key, value);
      trackedKeys.add(key);
      return ok(undefined, [storageUnavailableWarning()]);
    }
    try {
      storage.setItem(key, value);
      trackedKeys.add(key);
      return ok(undefined);
    } catch (error) {
      if (isQuotaError(error)) {
        return err(
          "storage_quota_exceeded",
          "Browser storage is full. Earlier saved data was kept.",
          { warnings: [quotaWarning()] },
        );
      }
      memoryFallback = true;
      memoryMap.set(key, value);
      trackedKeys.add(key);
      return ok(undefined, [storageUnavailableWarning()]);
    }
  }

  function removeRaw(key: string): Result<void, "storage_quota_exceeded"> {
    if (memoryFallback || storage === null) {
      memoryMap.delete(key);
      trackedKeys.delete(key);
      return ok(undefined, [storageUnavailableWarning()]);
    }
    try {
      storage.removeItem(key);
      trackedKeys.delete(key);
      return ok(undefined);
    } catch (error) {
      if (isQuotaError(error)) {
        return err(
          "storage_quota_exceeded",
          "Browser storage is full. Earlier saved data was kept.",
          { warnings: [quotaWarning()] },
        );
      }
      memoryFallback = true;
      memoryMap.delete(key);
      trackedKeys.delete(key);
      return ok(undefined, [storageUnavailableWarning()]);
    }
  }

  function readValidated<T>(
    key: string,
    schema: z.ZodType<T>,
  ): Result<T | null, CardStoreError> {
    const read = readRaw(key);
    if (read.value === null) {
      return ok(null, read.warnings);
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(read.value);
    } catch {
      quarantined.set(key, read.value);
      return err("corrupt_entry", "A saved entry could not be read.", {
        warnings: mergeWarnings(read.warnings, [corruptWarning()]),
      });
    }

    const version = readSchemaVersion(parsedJson);
    if (version !== undefined && version > SCHEMA_VERSION) {
      return err(
        "future_schema_version",
        "A saved entry was created by a newer version of the app.",
        { warnings: mergeWarnings(read.warnings, [futureWarning()]) },
      );
    }

    const parsed = schema.safeParse(parsedJson);
    if (!parsed.success) {
      quarantined.set(key, read.value);
      return err("corrupt_entry", "A saved entry could not be read.", {
        warnings: mergeWarnings(read.warnings, [corruptWarning()]),
      });
    }

    return ok(parsed.data, read.warnings);
  }

  function inspectExistingForWrite<T>(
    key: string,
    schema: z.ZodType<T>,
  ): Result<StorageWarning[], CardStoreError> {
    const read = readRaw(key);
    const warnings = [...read.warnings];
    if (read.value === null) {
      return ok(warnings);
    }

    let parsedJson: unknown;
    let jsonOk = true;
    try {
      parsedJson = JSON.parse(read.value);
    } catch {
      jsonOk = false;
    }

    if (jsonOk) {
      const version = readSchemaVersion(parsedJson);
      if (version !== undefined && version > SCHEMA_VERSION) {
        return err(
          "future_schema_version",
          "A saved entry was created by a newer version of the app.",
          { warnings: mergeWarnings(warnings, [futureWarning()]) },
        );
      }
      if (!schema.safeParse(parsedJson).success) {
        quarantined.set(key, read.value);
        warnings.push(corruptWarning());
      }
    } else {
      quarantined.set(key, read.value);
      warnings.push(corruptWarning());
    }

    return ok(warnings);
  }

  function readIndex(): Result<LibraryIndex | null, CardStoreError> {
    return readValidated(LIBRARY_INDEX_KEY, LibraryIndexSchema);
  }

  function writeIndex(index: LibraryIndex): Result<void, CardStoreError> {
    const existing = inspectExistingForWrite(
      LIBRARY_INDEX_KEY,
      LibraryIndexSchema,
    );
    if (!existing.ok) {
      return existing;
    }

    const parsed = LibraryIndexSchema.safeParse(index);
    if (!parsed.success) {
      return err("corrupt_entry", "The index is not valid.", {
        warnings: existing.data,
      });
    }

    const persisted = persistRaw(
      LIBRARY_INDEX_KEY,
      JSON.stringify(parsed.data),
    );
    if (!persisted.ok) {
      return err("storage_quota_exceeded", persisted.error.message, {
        warnings: mergeWarnings(existing.data, persisted.warnings),
      });
    }
    return ok(undefined, mergeWarnings(existing.data, persisted.warnings));
  }

  function readCard(cardId: string): Result<CardRecord | null, CardStoreError> {
    return readValidated(`${CARD_KEY_PREFIX}${cardId}`, CardRecordSchema);
  }

  function writeCard(card: CardRecord): Result<void, CardStoreError> {
    const parsed = CardRecordSchema.safeParse(card);
    if (!parsed.success) {
      return err("corrupt_entry", "The card record is not valid.");
    }

    const key = `${CARD_KEY_PREFIX}${parsed.data.id}`;
    const existing = inspectExistingForWrite(key, CardRecordSchema);
    if (!existing.ok) {
      return existing;
    }

    const persisted = persistRaw(key, JSON.stringify(parsed.data));
    if (!persisted.ok) {
      return err("storage_quota_exceeded", persisted.error.message, {
        warnings: mergeWarnings(existing.data, persisted.warnings),
      });
    }
    return ok(undefined, mergeWarnings(existing.data, persisted.warnings));
  }

  function removeCard(cardId: string): Result<void, CardStoreError> {
    const key = `${CARD_KEY_PREFIX}${cardId}`;
    const existing = inspectExistingForWrite(key, CardRecordSchema);
    if (!existing.ok) {
      return existing;
    }
    const removed = removeRaw(key);
    if (!removed.ok) {
      return err("storage_quota_exceeded", removed.error.message, {
        warnings: mergeWarnings(existing.data, removed.warnings),
      });
    }
    return ok(undefined, mergeWarnings(existing.data, removed.warnings));
  }

  function listCardKeys(): Result<string[], CardStoreError> {
    if (memoryFallback || storage === null) {
      const keys = [...memoryMap.keys()]
        .filter((key) => key.startsWith(CARD_KEY_PREFIX))
        .sort();
      return ok(keys, [storageUnavailableWarning()]);
    }

    try {
      if (
        typeof storage.key === "function" &&
        typeof storage.length === "number"
      ) {
        const keys: string[] = [];
        for (let index = 0; index < storage.length; index += 1) {
          const key = storage.key(index);
          if (typeof key === "string" && key.startsWith(CARD_KEY_PREFIX)) {
            keys.push(key);
            trackedKeys.add(key);
          }
        }
        return ok(keys.sort());
      }
      const keys = [...trackedKeys]
        .filter((key) => key.startsWith(CARD_KEY_PREFIX))
        .sort();
      return ok(keys);
    } catch {
      memoryFallback = true;
      const keys = [...memoryMap.keys()]
        .filter((key) => key.startsWith(CARD_KEY_PREFIX))
        .sort();
      return ok(keys, [storageUnavailableWarning()]);
    }
  }

  function getQuarantinedRaw(): Record<string, string> {
    return Object.fromEntries(quarantined.entries());
  }

  function subscribeLibraryChanges(
    listener: (event: LibraryChangeEvent) => void,
  ): () => void {
    let target = eventTarget ?? null;
    if (target === undefined || target === null) {
      try {
        const holder = globalThis as unknown as Partial<StorageEventTargetLike>;
        target =
          typeof holder.addEventListener === "function" &&
          typeof holder.removeEventListener === "function"
            ? (holder as StorageEventTargetLike)
            : null;
      } catch {
        target = null;
      }
    }
    if (!target) {
      return () => {};
    }

    const handler = (event: StorageEventLike) => {
      if (!event || typeof event !== "object") {
        return;
      }
      if (event.storageArea !== storage) {
        return;
      }
      const key = event.key;
      if (key === null) {
        listener({ key: null, kind: "cleared" });
        return;
      }
      if (typeof key !== "string" || !key.startsWith(STORAGE_KEY_PREFIX)) {
        return;
      }
      if (key === LIBRARY_INDEX_KEY) {
        listener({ key, kind: "index" });
      } else if (key.startsWith(CARD_KEY_PREFIX)) {
        listener({ key, kind: "card" });
      }
    };

    target.addEventListener("storage", handler);
    return () => target.removeEventListener("storage", handler);
  }

  return {
    readIndex,
    writeIndex,
    readCard,
    writeCard,
    removeCard,
    listCardKeys,
    getQuarantinedRaw,
    subscribeLibraryChanges,
    isUsingMemoryFallback: () => memoryFallback,
  };
}
