import {
  CARD_KEY_PREFIX,
  CardRecordSchema,
  DEFAULT_CARD_VALUES,
  DEFAULT_EXPORT_LAYOUT,
  EXPORT_LAYOUTS,
  LIBRARY_HARD_LIMIT,
  LIBRARY_SOFT_LIMIT,
  LogoRecordSchema,
  SCHEMA_VERSION,
  createDefaultCard,
  getDisplayTitle,
  sanitizeOriginalFilename,
  type BackupEnvelope,
  type BackupScope,
  type CardRecord,
  type ExportLayout,
  type LibraryIndex,
  type LogoRecord,
} from "@/lib/schema";
import { inspectPngDataUrl } from "@/lib/png-header";
import {
  parseBackupJson,
  serializeBackup,
  type BackupError,
  type SerializedBackup,
} from "@/lib/backup";
import {
  err,
  ok,
  warning,
  type Result,
  type StorageWarning,
} from "@/lib/result";
import { generateId as defaultGenerateId } from "@/lib/id";
import {
  createCardStore,
  type CardStore,
  type CardStoreError,
  type LibraryChangeEvent,
} from "@/lib/storage/card-store";
import {
  createLogoStore,
  type LogoStore,
  type LogoStoreError,
} from "@/lib/storage/logo-store";

export type LibraryError =
  | CardStoreError
  | LogoStoreError
  | BackupError
  | "library_limit_exceeded"
  | "card_not_found"
  | "validation_failed";

export interface HydratedLibrary {
  index: LibraryIndex;
  cards: CardRecord[];
  activeCard: CardRecord;
  quarantinedRaw: Record<string, string>;
  missingLogoCardIds: string[];
  futureVersionCardIds: string[];
  readOnlyIndex: boolean;
}

export interface LibraryStorageDeps {
  cardStore?: CardStore;
  logoStore?: LogoStore;
  clock?: () => string;
  generateId?: () => string;
}

export interface AttachLogoInput {
  dataUrl: string;
  originalName: string;
}

export type RestoreMode = "merge" | "replace";
export interface RestoreBackupOptions {
  mode: RestoreMode;
}

export interface ExportBackupOptions {
  scope?: BackupScope;
  cardId?: string;
  includesLogos?: boolean;
  exportLayout?: ExportLayout;
  now?: string | (() => string);
}

export type CardPatch = Partial<
  Omit<CardRecord, "id" | "schemaVersion" | "createdAt">
>;

export interface LibraryStorage {
  hydrate(): Promise<Result<HydratedLibrary, LibraryError>>;
  createCard(
    overrides?: Partial<CardRecord>,
  ): Promise<Result<CardRecord, LibraryError>>;
  saveCard(card: CardRecord): Promise<Result<CardRecord, LibraryError>>;
  saveCard(
    cardId: string,
    patch: CardPatch,
  ): Promise<Result<CardRecord, LibraryError>>;
  setActiveCard(cardId: string): Promise<Result<LibraryIndex, LibraryError>>;
  setExportLayout(
    layout: ExportLayout,
  ): Promise<Result<LibraryIndex, LibraryError>>;
  duplicateCard(cardId: string): Promise<Result<CardRecord, LibraryError>>;
  resetCard(cardId: string): Promise<Result<CardRecord, LibraryError>>;
  deleteCard(cardId: string): Promise<Result<LibraryIndex, LibraryError>>;
  attachLogo(
    cardId: string,
    input: AttachLogoInput,
  ): Promise<Result<CardRecord, LibraryError>>;
  clearLogo(cardId: string): Promise<Result<CardRecord, LibraryError>>;
  dismissMissingLogo(cardId: string): Promise<Result<CardRecord, LibraryError>>;
  restoreBackup(
    input: BackupEnvelope | string,
    options?: RestoreBackupOptions | RestoreMode,
  ): Promise<Result<HydratedLibrary, LibraryError>>;
  exportBackup(
    options?: ExportBackupOptions | BackupScope,
  ): Promise<Result<SerializedBackup, LibraryError>>;
  subscribe(listener: (event: LibraryChangeEvent) => void): () => void;
}

const quotaWarning = () =>
  warning(
    "storage-quota-exceeded",
    "Browser storage is full. Earlier saved data was kept.",
  );

const softLimitWarning = () =>
  warning(
    "library-soft-limit",
    `You have reached ${LIBRARY_SOFT_LIMIT} or more cards. Consider backing up or removing some.`,
  );

const missingLogoWarning = () =>
  warning(
    "missing-logo",
    "A card references a logo that could not be found. Upload it again or dismiss it.",
  );

const recoveredOrphansWarning = () =>
  warning(
    "recovered-orphan-cards",
    "Saved cards were recovered after the library index could not be read.",
  );

const corruptMissingWarning = () =>
  warning(
    "corrupt-entry-isolated",
    "A saved card listed in the library could not be found or read.",
  );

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

function fieldsFromIssues(error: {
  issues: Array<{ path: PropertyKey[]; message: string }>;
}): Record<string, string[]> | undefined {
  const fields: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key =
      issue.path.length > 0 ? issue.path.map(String).join(".") : "form";
    if (!fields[key]) {
      fields[key] = [];
    }
    fields[key]!.push(issue.message);
  }
  return Object.keys(fields).length > 0 ? fields : undefined;
}

export function createLibraryStorage(
  deps: LibraryStorageDeps = {},
): LibraryStorage {
  const cardStore = deps.cardStore ?? createCardStore();
  const logoStore = deps.logoStore ?? createLogoStore();
  const clock = deps.clock ?? (() => new Date().toISOString());
  const generateId = deps.generateId ?? (() => defaultGenerateId());

  function pushWarnings(
    target: StorageWarning[],
    incoming: StorageWarning[],
  ): void {
    for (const item of incoming) {
      if (!target.some((existing) => existing.code === item.code)) {
        target.push(item);
      }
    }
  }

  async function sweepOrphanLogos(): Promise<StorageWarning[]> {
    const warnings: StorageWarning[] = [];
    if (cardStore.isUsingMemoryFallback()) {
      return warnings;
    }
    const indexResult = cardStore.readIndex();
    pushWarnings(warnings, indexResult.warnings);
    if (!indexResult.ok || indexResult.data === null) {
      return warnings;
    }
    const referenced = new Set<string>();
    for (const cardId of indexResult.data.cardIds) {
      const cardResult = cardStore.readCard(cardId);
      pushWarnings(warnings, cardResult.warnings);
      if (!cardResult.ok || cardResult.data === null) {
        return warnings;
      }
      if (cardResult.data.logoId !== null) {
        referenced.add(cardResult.data.logoId);
      }
    }

    const idsResult = await logoStore.listLogoIds();
    pushWarnings(warnings, idsResult.warnings);
    if (!idsResult.ok) {
      return warnings;
    }
    for (const logoId of idsResult.data) {
      if (referenced.has(logoId)) {
        continue;
      }
      const deleted = await logoStore.deleteLogo(logoId);
      pushWarnings(warnings, deleted.warnings);
    }
    return warnings;
  }

  async function seedDefaultCard(): Promise<{
    index: LibraryIndex;
    card: CardRecord;
    warnings: StorageWarning[];
    persisted: boolean;
  }> {
    const now = clock();
    const card = createDefaultCard({ id: generateId(), now });
    const index: LibraryIndex = {
      schemaVersion: SCHEMA_VERSION,
      activeCardId: card.id,
      cardIds: [card.id],
      exportLayout: DEFAULT_EXPORT_LAYOUT,
      updatedAt: now,
    };
    const warnings: StorageWarning[] = [];

    const cardWrite = cardStore.writeCard(card);
    pushWarnings(warnings, cardWrite.warnings);
    if (!cardWrite.ok) {
      if (cardWrite.error.code === "storage_quota_exceeded") {
        pushWarnings(warnings, [quotaWarning()]);
      }
      return { index, card, warnings, persisted: false };
    }

    const indexWrite = cardStore.writeIndex(index);
    pushWarnings(warnings, indexWrite.warnings);
    if (!indexWrite.ok) {
      cardStore.removeCard(card.id);
      if (indexWrite.error.code === "storage_quota_exceeded") {
        pushWarnings(warnings, [quotaWarning()]);
      }
      return { index, card, warnings, persisted: false };
    }
    return { index, card, warnings, persisted: true };
  }

  function scanCardKeys(): {
    cards: CardRecord[];
    futureIds: string[];
    failed: boolean;
    warnings: StorageWarning[];
    truncated: boolean;
  } {
    const warnings: StorageWarning[] = [];
    const cards: CardRecord[] = [];
    const futureIds: string[] = [];
    let failed = false;

    const list = cardStore.listCardKeys();
    pushWarnings(warnings, list.warnings);
    if (!list.ok) {
      return { cards, futureIds, failed: true, warnings, truncated: false };
    }

    for (const key of list.data) {
      const id = key.startsWith(CARD_KEY_PREFIX)
        ? key.slice(CARD_KEY_PREFIX.length)
        : key;
      const cardResult = cardStore.readCard(id);
      pushWarnings(warnings, cardResult.warnings);
      if (!cardResult.ok) {
        failed = true;
        if (cardResult.error.code === "future_schema_version") {
          futureIds.push(id);
        }
        continue;
      }
      if (cardResult.data !== null) {
        cards.push(cardResult.data);
      }
    }

    cards.sort((left, right) =>
      left.createdAt < right.createdAt
        ? -1
        : left.createdAt > right.createdAt
          ? 1
          : 0,
    );

    let truncated = false;
    if (cards.length > LIBRARY_HARD_LIMIT) {
      cards.length = LIBRARY_HARD_LIMIT;
      truncated = true;
    }

    return { cards, futureIds, failed, warnings, truncated };
  }

  async function hydrate(): Promise<Result<HydratedLibrary, LibraryError>> {
    const warnings: StorageWarning[] = [];
    const indexResult = cardStore.readIndex();
    pushWarnings(warnings, indexResult.warnings);

    let index: LibraryIndex;
    let cards: CardRecord[] = [];
    let futureVersionCardIds: string[] = [];
    let readOnlyIndex = false;
    let indexWasValid = false;
    let hadCardFailure = false;

    if (indexResult.ok && indexResult.data !== null) {
      index = indexResult.data;
      indexWasValid = true;
      for (const cardId of index.cardIds) {
        const cardResult = cardStore.readCard(cardId);
        pushWarnings(warnings, cardResult.warnings);
        if (!cardResult.ok) {
          hadCardFailure = true;
          if (cardResult.error.code === "future_schema_version") {
            futureVersionCardIds.push(cardId);
          }
          continue;
        }
        if (cardResult.data === null) {
          hadCardFailure = true;
          pushWarnings(warnings, [corruptMissingWarning()]);
          continue;
        }
        cards.push(cardResult.data);
      }
      if (cards.length === 0) {
        const now = clock();
        const defaultCard = createDefaultCard({ id: generateId(), now });
        cards = [defaultCard];
        index = {
          ...index,
          activeCardId: defaultCard.id,
          cardIds: [defaultCard.id],
        };
      }
    } else if (
      !indexResult.ok &&
      indexResult.error.code === "future_schema_version"
    ) {
      readOnlyIndex = true;
      const scan = scanCardKeys();
      pushWarnings(warnings, scan.warnings);
      cards = scan.cards;
      futureVersionCardIds = scan.futureIds;
      hadCardFailure = scan.failed || scan.truncated;
      if (cards.length === 0) {
        const now = clock();
        cards = [createDefaultCard({ id: generateId(), now })];
      }
      const activeCard = cards[0]!;
      index = {
        schemaVersion: SCHEMA_VERSION,
        activeCardId: activeCard.id,
        cardIds: cards.map((card) => card.id),
        exportLayout: DEFAULT_EXPORT_LAYOUT,
        updatedAt: activeCard.updatedAt,
      };
    } else {
      const scan = scanCardKeys();
      pushWarnings(warnings, scan.warnings);
      cards = scan.cards;
      futureVersionCardIds = scan.futureIds;
      hadCardFailure = scan.failed || scan.truncated;

      if (cards.length > 0) {
        const now = clock();
        index = {
          schemaVersion: SCHEMA_VERSION,
          activeCardId: cards[0]!.id,
          cardIds: cards.map((card) => card.id),
          exportLayout: DEFAULT_EXPORT_LAYOUT,
          updatedAt: now,
        };
        pushWarnings(warnings, [recoveredOrphansWarning()]);
        const indexWrite = cardStore.writeIndex(index);
        pushWarnings(warnings, indexWrite.warnings);
        if (
          !indexWrite.ok &&
          indexWrite.error.code === "storage_quota_exceeded"
        ) {
          pushWarnings(warnings, [quotaWarning()]);
        }
      } else {
        const seeded = await seedDefaultCard();
        pushWarnings(warnings, seeded.warnings);
        index = seeded.index;
        cards = [seeded.card];
      }
      indexWasValid = false;
    }

    const missingLogoCardIds: string[] = [];
    if (!logoStore.isUsingMemoryFallback()) {
      const referencedIds = new Set<string>();
      for (const card of cards) {
        if (card.logoId !== null) {
          referencedIds.add(card.logoId);
        }
      }
      const missingIds = new Set<string>();
      for (const logoId of referencedIds) {
        const logoResult = await logoStore.getLogo(logoId);
        pushWarnings(warnings, logoResult.warnings);
        if (!logoResult.ok || logoResult.data === null) {
          missingIds.add(logoId);
        }
      }
      for (const card of cards) {
        if (card.logoId !== null && missingIds.has(card.logoId)) {
          missingLogoCardIds.push(card.id);
        }
      }
      if (missingLogoCardIds.length > 0) {
        pushWarnings(warnings, [missingLogoWarning()]);
      }
    }

    if (
      indexWasValid &&
      !readOnlyIndex &&
      !hadCardFailure &&
      futureVersionCardIds.length === 0 &&
      !cardStore.isUsingMemoryFallback()
    ) {
      const sweepWarnings = await sweepOrphanLogos();
      pushWarnings(warnings, sweepWarnings);
    }

    if (cards.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }

    const activeCard =
      cards.find((card) => card.id === index.activeCardId) ?? cards[0]!;
    if (activeCard.id !== index.activeCardId) {
      index = { ...index, activeCardId: activeCard.id };
    }

    return ok(
      {
        index,
        cards,
        activeCard,
        quarantinedRaw: cardStore.getQuarantinedRaw(),
        missingLogoCardIds,
        futureVersionCardIds,
        readOnlyIndex,
      },
      warnings,
    );
  }

  function mergeDefined<T extends object>(base: T, patch: Partial<T>): T {
    const result = { ...base } as Record<string, unknown>;
    for (const [key, value] of Object.entries(patch)) {
      if (value !== undefined) {
        result[key] = value;
      }
    }
    return result as T;
  }

  function failedIndex<E extends string>(result: {
    error: { code: E; message: string };
    warnings: StorageWarning[];
  }): Result<never, LibraryError> {
    return err(result.error.code as LibraryError, result.error.message, {
      warnings: result.warnings,
    });
  }

  async function createCard(
    overrides: Partial<CardRecord> = {},
  ): Promise<Result<CardRecord, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const existingIndex = indexResult.data;
    const warnings: StorageWarning[] = [...indexResult.warnings];
    const count = existingIndex ? existingIndex.cardIds.length : 0;
    if (count >= LIBRARY_HARD_LIMIT) {
      return err(
        "library_limit_exceeded",
        `The library can hold at most ${LIBRARY_HARD_LIMIT} cards.`,
        { warnings },
      );
    }

    const now = clock();
    const defaults = createDefaultCard({ id: generateId(), now });
    const merged = {
      ...mergeDefined(defaults, overrides),
      id: defaults.id,
      schemaVersion: SCHEMA_VERSION,
      createdAt: now,
      updatedAt: now,
    };
    const parsed = CardRecordSchema.safeParse(merged);
    if (!parsed.success) {
      return err("validation_failed", "Some card fields need attention.", {
        fields: fieldsFromIssues(parsed.error),
        warnings,
      });
    }
    const card = parsed.data;
    const newIndex: LibraryIndex = existingIndex
      ? {
          ...existingIndex,
          cardIds: [...existingIndex.cardIds, card.id],
          activeCardId: card.id,
          updatedAt: now,
        }
      : {
          schemaVersion: SCHEMA_VERSION,
          activeCardId: card.id,
          cardIds: [card.id],
          exportLayout: DEFAULT_EXPORT_LAYOUT,
          updatedAt: now,
        };

    const cardWrite = cardStore.writeCard(card);
    pushWarnings(warnings, cardWrite.warnings);
    if (!cardWrite.ok) {
      return err(cardWrite.error.code, cardWrite.error.message, { warnings });
    }

    const indexWrite = cardStore.writeIndex(newIndex);
    pushWarnings(warnings, indexWrite.warnings);
    if (!indexWrite.ok) {
      cardStore.removeCard(card.id);
      return err(indexWrite.error.code, indexWrite.error.message, { warnings });
    }

    if (newIndex.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(card, warnings);
  }

  async function saveCard(
    cardOrId: CardRecord | string,
    patch?: CardPatch,
  ): Promise<Result<CardRecord, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const index = indexResult.data;
    const warnings: StorageWarning[] = [...indexResult.warnings];
    if (index === null) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }

    const cardId = typeof cardOrId === "string" ? cardOrId : cardOrId.id;
    if (!index.cardIds.includes(cardId)) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }

    const existingResult = cardStore.readCard(cardId);
    pushWarnings(warnings, existingResult.warnings);
    if (!existingResult.ok) {
      return failedIndex(existingResult);
    }
    if (existingResult.data === null) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }
    const existing = existingResult.data;

    let candidate: CardRecord;
    if (typeof cardOrId === "string") {
      candidate = mergeDefined<CardRecord>(existing, patch ?? {});
    } else {
      const fullParse = CardRecordSchema.safeParse(cardOrId);
      candidate = fullParse.success
        ? fullParse.data
        : mergeDefined<CardRecord>(existing, cardOrId);
    }

    const now = clock();
    const parsed = CardRecordSchema.safeParse({
      ...candidate,
      id: cardId,
      schemaVersion: SCHEMA_VERSION,
      createdAt: existing.createdAt,
      updatedAt: now,
    });
    if (!parsed.success) {
      return err("validation_failed", "Some card fields need attention.", {
        fields: fieldsFromIssues(parsed.error),
        warnings,
      });
    }

    const saved = parsed.data;
    const write = cardStore.writeCard(saved);
    pushWarnings(warnings, write.warnings);
    if (!write.ok) {
      return err(write.error.code, write.error.message, { warnings });
    }
    if (index.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(saved, warnings);
  }

  async function setActiveCard(
    cardId: string,
  ): Promise<Result<LibraryIndex, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    if (indexResult.data === null) {
      return err("card_not_found", "The card could not be found.", {
        warnings: indexResult.warnings,
      });
    }
    const warnings: StorageWarning[] = [...indexResult.warnings];
    if (!indexResult.data.cardIds.includes(cardId)) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }
    const updated: LibraryIndex = {
      ...indexResult.data,
      activeCardId: cardId,
      updatedAt: clock(),
    };
    const write = cardStore.writeIndex(updated);
    pushWarnings(warnings, write.warnings);
    if (!write.ok) {
      return err(write.error.code, write.error.message, { warnings });
    }
    if (updated.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(updated, warnings);
  }

  async function setExportLayout(
    layout: ExportLayout,
  ): Promise<Result<LibraryIndex, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    if (indexResult.data === null) {
      return err("card_not_found", "The library could not be found.", {
        warnings: indexResult.warnings,
      });
    }
    const warnings: StorageWarning[] = [...indexResult.warnings];
    if (!(EXPORT_LAYOUTS as readonly string[]).includes(layout)) {
      return err("validation_failed", "Unsupported export layout.", {
        warnings,
      });
    }
    const updated: LibraryIndex = {
      ...indexResult.data,
      exportLayout: layout,
      updatedAt: clock(),
    };
    const write = cardStore.writeIndex(updated);
    pushWarnings(warnings, write.warnings);
    if (!write.ok) {
      return err(write.error.code, write.error.message, { warnings });
    }
    if (updated.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(updated, warnings);
  }

  async function duplicateCard(
    cardId: string,
  ): Promise<Result<CardRecord, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const index = indexResult.data;
    const warnings: StorageWarning[] = [...indexResult.warnings];
    if (index === null || !index.cardIds.includes(cardId)) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }
    if (index.cardIds.length >= LIBRARY_HARD_LIMIT) {
      return err(
        "library_limit_exceeded",
        `The library can hold at most ${LIBRARY_HARD_LIMIT} cards.`,
        { warnings },
      );
    }

    const sourceResult = cardStore.readCard(cardId);
    pushWarnings(warnings, sourceResult.warnings);
    if (!sourceResult.ok) {
      return failedIndex(sourceResult);
    }
    if (sourceResult.data === null) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }
    const source = sourceResult.data;
    const now = clock();

    const copySuffix = " (Copy)";
    const sourceTitle = getDisplayTitle(source);
    const copyLabel =
      sourceTitle.length + copySuffix.length <= 80
        ? `${sourceTitle}${copySuffix}`
        : `${sourceTitle.slice(0, 80 - copySuffix.length).trimEnd()}${copySuffix}`;

    let clonedLogo: LogoRecord | null = null;
    let missingLogo = false;
    if (source.logoId !== null) {
      const logoResult = await logoStore.getLogo(source.logoId);
      pushWarnings(warnings, logoResult.warnings);
      if (!logoResult.ok) {
        if (logoResult.error.code === "future_schema_version") {
          return failedIndex(logoResult);
        }
        missingLogo = true;
      } else if (logoResult.data === null) {
        missingLogo = true;
      } else {
        const parsedLogo = LogoRecordSchema.safeParse({
          ...logoResult.data,
          id: generateId(),
          createdAt: now,
        });
        if (parsedLogo.success) {
          clonedLogo = parsedLogo.data;
        } else {
          missingLogo = true;
        }
      }
    }
    if (missingLogo) {
      pushWarnings(warnings, [missingLogoWarning()]);
    }

    const parsedCard = CardRecordSchema.safeParse({
      ...source,
      id: generateId(),
      label: copyLabel,
      createdAt: now,
      updatedAt: now,
      logoId: clonedLogo ? clonedLogo.id : null,
    });
    if (!parsedCard.success) {
      return err("validation_failed", "Some card fields need attention.", {
        fields: fieldsFromIssues(parsedCard.error),
        warnings,
      });
    }
    const copy = parsedCard.data;
    const insertAt = index.cardIds.indexOf(cardId);
    const updatedIndex: LibraryIndex = {
      ...index,
      cardIds: [
        ...index.cardIds.slice(0, insertAt + 1),
        copy.id,
        ...index.cardIds.slice(insertAt + 1),
      ],
      activeCardId: copy.id,
      updatedAt: now,
    };

    if (clonedLogo) {
      const logoWrite = await logoStore.putLogo(clonedLogo);
      pushWarnings(warnings, logoWrite.warnings);
      if (!logoWrite.ok) {
        return failedIndex(logoWrite);
      }
    }

    const cardWrite = cardStore.writeCard(copy);
    pushWarnings(warnings, cardWrite.warnings);
    if (!cardWrite.ok) {
      if (clonedLogo) {
        await logoStore.deleteLogo(clonedLogo.id);
      }
      return err(cardWrite.error.code, cardWrite.error.message, { warnings });
    }

    const indexWrite = cardStore.writeIndex(updatedIndex);
    pushWarnings(warnings, indexWrite.warnings);
    if (!indexWrite.ok) {
      if (clonedLogo) {
        await logoStore.deleteLogo(clonedLogo.id);
      }
      cardStore.removeCard(copy.id);
      return err(indexWrite.error.code, indexWrite.error.message, { warnings });
    }

    if (updatedIndex.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(copy, warnings);
  }

  async function resetCard(
    cardId: string,
  ): Promise<Result<CardRecord, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const index = indexResult.data;
    const warnings: StorageWarning[] = [...indexResult.warnings];
    if (index === null || !index.cardIds.includes(cardId)) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }

    const existingResult = cardStore.readCard(cardId);
    pushWarnings(warnings, existingResult.warnings);
    if (!existingResult.ok) {
      return failedIndex(existingResult);
    }
    if (existingResult.data === null) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }
    const existing = existingResult.data;
    const previousLogoId = existing.logoId;
    const now = clock();

    const parsed = CardRecordSchema.safeParse({
      schemaVersion: SCHEMA_VERSION,
      id: cardId,
      createdAt: existing.createdAt,
      updatedAt: now,
      ...DEFAULT_CARD_VALUES,
    });
    if (!parsed.success) {
      return err("validation_failed", "Some card fields need attention.", {
        fields: fieldsFromIssues(parsed.error),
        warnings,
      });
    }
    const reset = parsed.data;

    const cardWrite = cardStore.writeCard(reset);
    pushWarnings(warnings, cardWrite.warnings);
    if (!cardWrite.ok) {
      return err(cardWrite.error.code, cardWrite.error.message, { warnings });
    }

    if (previousLogoId !== null) {
      const deleted = await logoStore.deleteLogo(previousLogoId);
      pushWarnings(warnings, deleted.warnings);
    }

    const sweepWarnings = await sweepOrphanLogos();
    pushWarnings(warnings, sweepWarnings);

    if (index.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(reset, warnings);
  }

  async function deleteCard(
    cardId: string,
  ): Promise<Result<LibraryIndex, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const index = indexResult.data;
    const warnings: StorageWarning[] = [...indexResult.warnings];
    if (index === null || !index.cardIds.includes(cardId)) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }

    const existingResult = cardStore.readCard(cardId);
    pushWarnings(warnings, existingResult.warnings);
    if (
      !existingResult.ok &&
      existingResult.error.code === "future_schema_version"
    ) {
      return failedIndex(existingResult);
    }
    const existing = existingResult.ok ? existingResult.data : null;
    const previousLogoId = existing ? existing.logoId : null;
    const now = clock();
    const remainingIds = index.cardIds.filter((id) => id !== cardId);

    let newIndex: LibraryIndex;
    let newDefaultCard: CardRecord | null = null;
    if (remainingIds.length === 0) {
      newDefaultCard = createDefaultCard({ id: generateId(), now });
      newIndex = {
        schemaVersion: SCHEMA_VERSION,
        activeCardId: newDefaultCard.id,
        cardIds: [newDefaultCard.id],
        exportLayout: index.exportLayout,
        updatedAt: now,
      };
      const defaultWrite = cardStore.writeCard(newDefaultCard);
      pushWarnings(warnings, defaultWrite.warnings);
      if (!defaultWrite.ok) {
        return err(defaultWrite.error.code, defaultWrite.error.message, {
          warnings,
        });
      }
    } else {
      const nextActive =
        index.activeCardId === cardId ? remainingIds[0]! : index.activeCardId;
      newIndex = {
        ...index,
        cardIds: remainingIds,
        activeCardId: nextActive,
        updatedAt: now,
      };
    }

    const indexWrite = cardStore.writeIndex(newIndex);
    pushWarnings(warnings, indexWrite.warnings);
    if (!indexWrite.ok) {
      if (newDefaultCard) {
        cardStore.removeCard(newDefaultCard.id);
      }
      return err(indexWrite.error.code, indexWrite.error.message, {
        warnings,
      });
    }

    const removed = cardStore.removeCard(cardId);
    pushWarnings(warnings, removed.warnings);

    if (previousLogoId !== null) {
      const deleted = await logoStore.deleteLogo(previousLogoId);
      pushWarnings(warnings, deleted.warnings);
    }

    const sweepWarnings = await sweepOrphanLogos();
    pushWarnings(warnings, sweepWarnings);

    if (newIndex.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(newIndex, warnings);
  }

  async function attachLogo(
    cardId: string,
    input: AttachLogoInput,
  ): Promise<Result<CardRecord, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const index = indexResult.data;
    const warnings: StorageWarning[] = [...indexResult.warnings];
    if (index === null || !index.cardIds.includes(cardId)) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }

    const dataUrl = (input as AttachLogoInput | undefined)?.dataUrl ?? "";
    const inspected = inspectPngDataUrl(dataUrl);
    if (!inspected.ok) {
      return err(
        "logo_invalid",
        "The logo must be a valid PNG within the size limits.",
        { warnings },
      );
    }

    const existingResult = cardStore.readCard(cardId);
    pushWarnings(warnings, existingResult.warnings);
    if (!existingResult.ok) {
      return failedIndex(existingResult);
    }
    if (existingResult.data === null) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }
    const existing = existingResult.data;
    const now = clock();

    const parsedLogo = LogoRecordSchema.safeParse({
      schemaVersion: SCHEMA_VERSION,
      id: generateId(),
      dataUrl,
      mimeType: "image/png",
      width: inspected.data.width,
      height: inspected.data.height,
      byteSize: inspected.data.byteSize,
      originalName: sanitizeOriginalFilename(input.originalName),
      createdAt: now,
    });
    if (!parsedLogo.success) {
      return err("logo_invalid", "The logo could not be prepared.", {
        warnings,
      });
    }
    const newLogo = parsedLogo.data;

    const parsedCard = CardRecordSchema.safeParse({
      ...existing,
      logoId: newLogo.id,
      updatedAt: now,
    });
    if (!parsedCard.success) {
      return err("validation_failed", "Some card fields need attention.", {
        fields: fieldsFromIssues(parsedCard.error),
        warnings,
      });
    }
    const updatedCard = parsedCard.data;

    const logoWrite = await logoStore.putLogo(newLogo);
    pushWarnings(warnings, logoWrite.warnings);
    if (!logoWrite.ok) {
      return failedIndex(logoWrite);
    }

    const cardWrite = cardStore.writeCard(updatedCard);
    pushWarnings(warnings, cardWrite.warnings);
    if (!cardWrite.ok) {
      await logoStore.deleteLogo(newLogo.id);
      return err(cardWrite.error.code, cardWrite.error.message, { warnings });
    }

    if (existing.logoId !== null && existing.logoId !== newLogo.id) {
      const deleted = await logoStore.deleteLogo(existing.logoId);
      pushWarnings(warnings, deleted.warnings);
    }

    if (index.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(updatedCard, warnings);
  }

  async function clearLogo(
    cardId: string,
  ): Promise<Result<CardRecord, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const index = indexResult.data;
    const warnings: StorageWarning[] = [...indexResult.warnings];
    if (index === null || !index.cardIds.includes(cardId)) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }

    const existingResult = cardStore.readCard(cardId);
    pushWarnings(warnings, existingResult.warnings);
    if (!existingResult.ok) {
      return failedIndex(existingResult);
    }
    if (existingResult.data === null) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }
    const existing = existingResult.data;
    if (existing.logoId === null) {
      if (index.cardIds.length >= LIBRARY_SOFT_LIMIT) {
        pushWarnings(warnings, [softLimitWarning()]);
      }
      return ok(existing, warnings);
    }

    const oldLogoId = existing.logoId;
    const now = clock();
    const parsed = CardRecordSchema.safeParse({
      ...existing,
      logoId: null,
      updatedAt: now,
    });
    if (!parsed.success) {
      return err("validation_failed", "Some card fields need attention.", {
        fields: fieldsFromIssues(parsed.error),
        warnings,
      });
    }
    const updated = parsed.data;

    const cardWrite = cardStore.writeCard(updated);
    pushWarnings(warnings, cardWrite.warnings);
    if (!cardWrite.ok) {
      return err(cardWrite.error.code, cardWrite.error.message, { warnings });
    }

    const deleted = await logoStore.deleteLogo(oldLogoId);
    pushWarnings(warnings, deleted.warnings);

    if (index.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(updated, warnings);
  }

  async function dismissMissingLogo(
    cardId: string,
  ): Promise<Result<CardRecord, LibraryError>> {
    const indexResult = cardStore.readIndex();
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const index = indexResult.data;
    const warnings: StorageWarning[] = [...indexResult.warnings];
    if (index === null || !index.cardIds.includes(cardId)) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }

    const existingResult = cardStore.readCard(cardId);
    pushWarnings(warnings, existingResult.warnings);
    if (!existingResult.ok) {
      return failedIndex(existingResult);
    }
    if (existingResult.data === null) {
      return err("card_not_found", "The card could not be found.", {
        warnings,
      });
    }
    const existing = existingResult.data;
    if (existing.logoId === null) {
      if (index.cardIds.length >= LIBRARY_SOFT_LIMIT) {
        pushWarnings(warnings, [softLimitWarning()]);
      }
      return ok(existing, warnings);
    }

    const parsed = CardRecordSchema.safeParse({
      ...existing,
      logoId: null,
      updatedAt: clock(),
    });
    if (!parsed.success) {
      return err("validation_failed", "Some card fields need attention.", {
        fields: fieldsFromIssues(parsed.error),
        warnings,
      });
    }
    const updated = parsed.data;

    const cardWrite = cardStore.writeCard(updated);
    pushWarnings(warnings, cardWrite.warnings);
    if (!cardWrite.ok) {
      return err(cardWrite.error.code, cardWrite.error.message, { warnings });
    }

    if (index.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }
    return ok(updated, warnings);
  }

  async function restoreBackup(
    input: BackupEnvelope | string,
    options?: RestoreBackupOptions | RestoreMode,
  ): Promise<Result<HydratedLibrary, LibraryError>> {
    const mode: RestoreMode =
      typeof options === "string" ? options : (options?.mode ?? "merge");

    let backupText: string;
    if (typeof input === "string") {
      backupText = input;
    } else {
      try {
        backupText = JSON.stringify(input);
      } catch {
        return err("schema_invalid", "The backup could not be read.");
      }
    }

    const parsed = parseBackupJson(backupText);
    if (!parsed.ok) {
      return err(parsed.error.code, parsed.error.message, {
        fields: parsed.error.fields,
        warnings: parsed.warnings,
      });
    }
    const backup = parsed.data;

    const result =
      mode === "merge"
        ? await mergeBackup(backup)
        : await replaceBackup(backup);
    if (!result.ok) {
      return result;
    }
    return result;
  }

  async function mergeBackup(
    backup: BackupEnvelope,
  ): Promise<Result<HydratedLibrary, LibraryError>> {
    const warnings: StorageWarning[] = [];
    const indexResult = cardStore.readIndex();
    pushWarnings(warnings, indexResult.warnings);
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const existingIndex = indexResult.data;
    const existingCount = existingIndex ? existingIndex.cardIds.length : 0;
    if (existingCount + backup.cards.length > LIBRARY_HARD_LIMIT) {
      return err(
        "library_limit_exceeded",
        `The library can hold at most ${LIBRARY_HARD_LIMIT} cards.`,
        { warnings },
      );
    }

    const now = clock();
    const logoIdMap = new Map<string, string>();
    const newLogos: LogoRecord[] = [];
    if (backup.includesLogos) {
      for (const logo of backup.logos) {
        const freshId = generateId();
        const parsedLogo = LogoRecordSchema.safeParse({
          ...logo,
          id: freshId,
        });
        if (!parsedLogo.success) {
          return err(
            "logo_invalid",
            "A logo in the backup could not be read.",
            {
              warnings,
            },
          );
        }
        logoIdMap.set(logo.id, freshId);
        newLogos.push(parsedLogo.data);
      }
    }

    const newCards: CardRecord[] = [];
    for (const card of backup.cards) {
      const mappedLogoId =
        card.logoId !== null ? (logoIdMap.get(card.logoId) ?? null) : null;
      const parsedCard = CardRecordSchema.safeParse({
        ...card,
        id: generateId(),
        createdAt: card.createdAt,
        updatedAt: now,
        logoId: mappedLogoId,
      });
      if (!parsedCard.success) {
        return err("validation_failed", "Some card fields need attention.", {
          fields: fieldsFromIssues(parsedCard.error),
          warnings,
        });
      }
      newCards.push(parsedCard.data);
    }

    const newIndex: LibraryIndex =
      existingIndex !== null
        ? {
            ...existingIndex,
            cardIds: [
              ...existingIndex.cardIds,
              ...newCards.map((card) => card.id),
            ],
            updatedAt: now,
          }
        : {
            schemaVersion: SCHEMA_VERSION,
            activeCardId: newCards[0]!.id,
            cardIds: newCards.map((card) => card.id),
            exportLayout: backup.exportLayout ?? DEFAULT_EXPORT_LAYOUT,
            updatedAt: now,
          };

    const writtenLogoIds: string[] = [];
    const writtenCardIds: string[] = [];

    const rollback = async () => {
      for (const cardId of writtenCardIds) {
        cardStore.removeCard(cardId);
      }
      for (const logoId of writtenLogoIds) {
        await logoStore.deleteLogo(logoId);
      }
    };

    for (const logo of newLogos) {
      const write = await logoStore.putLogo(logo);
      pushWarnings(warnings, write.warnings);
      if (!write.ok) {
        await rollback();
        return failedIndex(write);
      }
      writtenLogoIds.push(logo.id);
    }

    for (const card of newCards) {
      const write = cardStore.writeCard(card);
      pushWarnings(warnings, write.warnings);
      if (!write.ok) {
        await rollback();
        return err(write.error.code, write.error.message, { warnings });
      }
      writtenCardIds.push(card.id);
    }

    const indexWrite = cardStore.writeIndex(newIndex);
    pushWarnings(warnings, indexWrite.warnings);
    if (!indexWrite.ok) {
      await rollback();
      return err(indexWrite.error.code, indexWrite.error.message, { warnings });
    }

    if (newIndex.cardIds.length >= LIBRARY_SOFT_LIMIT) {
      pushWarnings(warnings, [softLimitWarning()]);
    }

    const hydrated = await hydrate();
    if (!hydrated.ok) {
      return hydrated;
    }
    return ok(hydrated.data, mergeWarnings(warnings, hydrated.warnings));
  }

  async function replaceBackup(
    backup: BackupEnvelope,
  ): Promise<Result<HydratedLibrary, LibraryError>> {
    const warnings: StorageWarning[] = [];
    if (backup.cards.length < 1 || backup.cards.length > LIBRARY_HARD_LIMIT) {
      return err(
        "library_limit_exceeded",
        `The library must hold between 1 and ${LIBRARY_HARD_LIMIT} cards.`,
        { warnings },
      );
    }

    const indexResult = cardStore.readIndex();
    pushWarnings(warnings, indexResult.warnings);
    if (!indexResult.ok) {
      if (indexResult.error.code === "future_schema_version") {
        return failedIndex(indexResult);
      }
    }
    const oldIndex = indexResult.ok ? indexResult.data : null;

    const oldCardSnapshots = new Map<string, CardRecord>();
    const oldCardIds = new Set<string>();
    const listResult = cardStore.listCardKeys();
    pushWarnings(warnings, listResult.warnings);
    if (listResult.ok) {
      for (const key of listResult.data) {
        const id = key.startsWith(CARD_KEY_PREFIX)
          ? key.slice(CARD_KEY_PREFIX.length)
          : key;
        oldCardIds.add(id);
        const cardResult = cardStore.readCard(id);
        pushWarnings(warnings, cardResult.warnings);
        if (!cardResult.ok) {
          if (cardResult.error.code === "future_schema_version") {
            return failedIndex(cardResult);
          }
          continue;
        }
        if (cardResult.data !== null) {
          oldCardSnapshots.set(id, cardResult.data);
        }
      }
    }
    if (oldIndex !== null) {
      for (const cardId of oldIndex.cardIds) {
        oldCardIds.add(cardId);
        if (oldCardSnapshots.has(cardId)) {
          continue;
        }
        const cardResult = cardStore.readCard(cardId);
        pushWarnings(warnings, cardResult.warnings);
        if (!cardResult.ok) {
          if (cardResult.error.code === "future_schema_version") {
            return failedIndex(cardResult);
          }
          continue;
        }
        if (cardResult.data !== null) {
          oldCardSnapshots.set(cardId, cardResult.data);
        }
      }
    }

    const incomingLogoIds = new Set(backup.logos.map((logo) => logo.id));
    const collidingLogos = new Map<string, LogoRecord>();
    const logoIdsResult = await logoStore.listLogoIds();
    pushWarnings(warnings, logoIdsResult.warnings);
    if (logoIdsResult.ok) {
      for (const logoId of logoIdsResult.data) {
        const logoResult = await logoStore.getLogo(logoId);
        pushWarnings(warnings, logoResult.warnings);
        if (!logoResult.ok) {
          if (logoResult.error.code === "future_schema_version") {
            return failedIndex(logoResult);
          }
          continue;
        }
        if (logoResult.data !== null && incomingLogoIds.has(logoId)) {
          collidingLogos.set(logoId, logoResult.data);
        }
      }
    }

    const now = clock();
    const newIndex: LibraryIndex = {
      schemaVersion: SCHEMA_VERSION,
      activeCardId: backup.cards[0]!.id,
      cardIds: backup.cards.map((card) => card.id),
      exportLayout: backup.exportLayout ?? DEFAULT_EXPORT_LAYOUT,
      updatedAt: now,
    };

    const writtenLogoIds: string[] = [];
    const writtenCardIds: string[] = [];

    const rollback = async () => {
      for (const cardId of writtenCardIds) {
        const snapshot = oldCardSnapshots.get(cardId);
        if (snapshot) {
          cardStore.writeCard(snapshot);
        } else {
          cardStore.removeCard(cardId);
        }
      }
      for (const logoId of writtenLogoIds) {
        const snapshot = collidingLogos.get(logoId);
        if (snapshot) {
          await logoStore.putLogo(snapshot);
        } else {
          await logoStore.deleteLogo(logoId);
        }
      }
    };

    for (const logo of backup.logos) {
      const write = await logoStore.putLogo(logo);
      pushWarnings(warnings, write.warnings);
      if (!write.ok) {
        await rollback();
        return failedIndex(write);
      }
      writtenLogoIds.push(logo.id);
    }

    for (const card of backup.cards) {
      const write = cardStore.writeCard(card);
      pushWarnings(warnings, write.warnings);
      if (!write.ok) {
        await rollback();
        return err(write.error.code, write.error.message, { warnings });
      }
      writtenCardIds.push(card.id);
    }

    const indexWrite = cardStore.writeIndex(newIndex);
    pushWarnings(warnings, indexWrite.warnings);
    if (!indexWrite.ok) {
      await rollback();
      return err(indexWrite.error.code, indexWrite.error.message, { warnings });
    }

    const newCardIds = new Set(newIndex.cardIds);
    for (const oldCardId of oldCardIds) {
      if (!newCardIds.has(oldCardId)) {
        const removed = cardStore.removeCard(oldCardId);
        pushWarnings(warnings, removed.warnings);
      }
    }

    const sweepWarnings = await sweepOrphanLogos();
    pushWarnings(warnings, sweepWarnings);

    const hydrated = await hydrate();
    if (!hydrated.ok) {
      return hydrated;
    }
    return ok(hydrated.data, mergeWarnings(warnings, hydrated.warnings));
  }

  async function exportBackup(
    options?: ExportBackupOptions | BackupScope,
  ): Promise<Result<SerializedBackup, LibraryError>> {
    const opts: ExportBackupOptions =
      typeof options === "string" ? { scope: options } : (options ?? {});
    const scope: BackupScope = opts.scope ?? "library";
    const includesLogos = opts.includesLogos ?? true;
    const warnings: StorageWarning[] = [];

    const indexResult = cardStore.readIndex();
    pushWarnings(warnings, indexResult.warnings);
    if (!indexResult.ok) {
      return failedIndex(indexResult);
    }
    const index = indexResult.data;
    if (index === null) {
      return err("card_not_found", "The library could not be found.", {
        warnings,
      });
    }

    let selectedIds: string[];
    if (scope === "card") {
      if (opts.cardId === undefined || !index.cardIds.includes(opts.cardId)) {
        return err("card_not_found", "The card could not be found.", {
          warnings,
        });
      }
      selectedIds = [opts.cardId];
    } else if (scope === "library") {
      selectedIds = [...index.cardIds];
    } else {
      return err("invalid_backup_scope", "Unsupported backup scope.", {
        warnings,
      });
    }

    const cards: CardRecord[] = [];
    for (const cardId of selectedIds) {
      const cardResult = cardStore.readCard(cardId);
      pushWarnings(warnings, cardResult.warnings);
      if (!cardResult.ok) {
        return failedIndex(cardResult);
      }
      if (cardResult.data === null) {
        return err(
          "card_not_found",
          "A card in the backup could not be found.",
          {
            warnings,
          },
        );
      }
      cards.push(cardResult.data);
    }

    const logos: LogoRecord[] = [];
    if (includesLogos) {
      const seen = new Set<string>();
      for (const card of cards) {
        if (card.logoId === null || seen.has(card.logoId)) {
          continue;
        }
        seen.add(card.logoId);
        const logoResult = await logoStore.getLogo(card.logoId);
        pushWarnings(warnings, logoResult.warnings);
        if (!logoResult.ok) {
          if (
            logoResult.error.code === "corrupt_entry" ||
            logoResult.error.code === "storage_quota_exceeded"
          ) {
            continue;
          }
          return failedIndex(logoResult);
        }
        if (logoResult.data === null) {
          continue;
        }
        logos.push(logoResult.data);
      }
    }

    if (cards.length < 1 || cards.length > LIBRARY_HARD_LIMIT) {
      return err(
        "invalid_backup_scope",
        `A library backup must contain between 1 and ${LIBRARY_HARD_LIMIT} cards.`,
        { warnings },
      );
    }

    const serialized = serializeBackup({
      scope,
      cards,
      logos,
      includesLogos,
      exportLayout:
        scope === "library"
          ? (opts.exportLayout ?? index.exportLayout)
          : undefined,
      now: opts.now ?? clock,
    });
    if (!serialized.ok) {
      return err(serialized.error.code, serialized.error.message, {
        fields: serialized.error.fields,
        warnings: mergeWarnings(warnings, serialized.warnings),
      });
    }
    return ok(serialized.data, mergeWarnings(warnings, serialized.warnings));
  }

  function subscribe(
    listener: (event: LibraryChangeEvent) => void,
  ): () => void {
    return cardStore.subscribeLibraryChanges(listener);
  }

  return {
    hydrate,
    createCard,
    saveCard,
    setActiveCard,
    setExportLayout,
    duplicateCard,
    resetCard,
    deleteCard,
    attachLogo,
    clearLogo,
    dismissMissingLogo,
    restoreBackup,
    exportBackup,
    subscribe,
  };
}
