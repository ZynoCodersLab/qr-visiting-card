import { z } from "zod";
import { inspectPngDataUrl } from "@/lib/png-header";
import { safeJsonParse } from "@/lib/safe-json";
import { err, ok, warning, type Result } from "@/lib/result";
import {
  BACKUP_FORMAT,
  BackupEnvelopeSchema,
  LIBRARY_HARD_LIMIT,
  MAX_BACKUP_BYTES,
  SCHEMA_VERSION,
  getDisplayTitle,
  validateCardForExport,
  type BackupEnvelope,
  type BackupScope,
  type CardRecord,
  type ExportLayout,
  type LogoRecord,
} from "@/lib/schema";

export type BackupError =
  | "file_too_large"
  | "invalid_json"
  | "unsupported_format"
  | "future_schema_version"
  | "schema_invalid"
  | "duplicate_id"
  | "missing_logo"
  | "orphan_logo"
  | "unexpected_logos"
  | "logo_invalid"
  | "invalid_backup_scope"
  | "missing_referenced_logo";

export interface SerializeBackupOptions {
  scope: BackupScope;
  cards: CardRecord[];
  logos: LogoRecord[];
  includesLogos: boolean;
  exportLayout?: ExportLayout;
  now?: string | (() => string);
}

export interface SerializedBackup {
  json: string;
  filename: string;
  byteSize: number;
}

function slugifyTitle(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return slug.length > 0 ? slug : "untitled-card";
}

function resolveTimestamp(now: string | (() => string) | undefined): string {
  if (typeof now === "function") {
    return now();
  }
  return now ?? new Date().toISOString();
}

function collectFields(
  error: z.ZodError,
): Record<string, string[]> | undefined {
  const flat = z.flattenError(error);
  const fields: Record<string, string[]> = {};
  const fieldErrors = flat.fieldErrors as Record<string, string[] | undefined>;
  for (const [field, messages] of Object.entries(fieldErrors)) {
    if (messages && messages.length > 0) {
      fields[field] = messages;
    }
  }
  return Object.keys(fields).length > 0 ? fields : undefined;
}

export function serializeBackup(
  options: SerializeBackupOptions,
): Result<SerializedBackup, BackupError> {
  const { scope, includesLogos } = options;
  const cardCount = options.cards.length;

  if (scope !== "card" && scope !== "library") {
    return err("invalid_backup_scope", "Unsupported backup scope.");
  }
  if (scope === "card" && cardCount !== 1) {
    return err(
      "invalid_backup_scope",
      "A single card backup must contain exactly one card.",
    );
  }
  if (
    scope === "library" &&
    (cardCount < 1 || cardCount > LIBRARY_HARD_LIMIT)
  ) {
    return err(
      "invalid_backup_scope",
      `A library backup must contain between 1 and ${LIBRARY_HARD_LIMIT} cards.`,
    );
  }

  const exportedAt = resolveTimestamp(options.now);

  let exportedCards: CardRecord[];
  let exportedLogos: LogoRecord[];

  if (!includesLogos) {
    exportedCards = options.cards.map((card) =>
      card.logoId === null ? card : { ...card, logoId: null },
    );
    exportedLogos = [];
  } else {
    const logoById = new Map(options.logos.map((logo) => [logo.id, logo]));
    const referencedLogoIds = new Set<string>();
    const preparedCards: CardRecord[] = [];

    for (const card of options.cards) {
      if (card.logoId !== null) {
        if (!logoById.has(card.logoId)) {
          return err(
            "missing_referenced_logo",
            "A card references a logo that is not included in the backup.",
          );
        }
        referencedLogoIds.add(card.logoId);
      }
      preparedCards.push(card);
    }

    exportedCards = preparedCards;
    exportedLogos = options.logos.filter((logo) =>
      referencedLogoIds.has(logo.id),
    );
  }

  const envelope: BackupEnvelope = {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    scope,
    exportedAt,
    includesLogos,
    ...(scope === "library" && options.exportLayout !== undefined
      ? { exportLayout: options.exportLayout }
      : {}),
    cards: exportedCards,
    logos: exportedLogos,
  };

  const parsed = BackupEnvelopeSchema.safeParse(envelope);
  if (!parsed.success) {
    return err("schema_invalid", "The backup could not be created.", {
      fields: collectFields(parsed.error),
    });
  }

  const validated = parsed.data;
  const json = JSON.stringify(validated);
  const byteSize = new TextEncoder().encode(json).length;

  const warnings = [];
  if (validated.cards.some((card) => !validateCardForExport(card).ok)) {
    warnings.push(
      warning(
        "incomplete-card-backup",
        "Some cards are incomplete drafts and may not be ready to export.",
      ),
    );
  }
  if (byteSize > MAX_BACKUP_BYTES) {
    warnings.push(
      warning(
        "backup-exceeds-import-limit",
        "This backup is larger than the import limit. Export single cards or leave logos out.",
      ),
    );
  }

  const date = new Date(exportedAt).toISOString().slice(0, 10);
  const filename =
    scope === "library"
      ? `qr-visiting-card-library-${date}.json`
      : `qr-visiting-card-${slugifyTitle(getDisplayTitle(validated.cards[0]!))}-${date}.json`;

  return ok({ json, filename, byteSize }, warnings);
}

export function parseBackupJson(
  text: string,
): Result<BackupEnvelope, BackupError> {
  const parsed = safeJsonParse(text);
  if (!parsed.ok) {
    if (parsed.error.code === "file_too_large") {
      return err(
        "file_too_large",
        "The backup file is larger than the allowed limit.",
      );
    }
    return err("invalid_json", "The backup file is not valid JSON.");
  }

  const value = parsed.data;
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return err("schema_invalid", "The backup file is not valid.");
  }

  const record = value as Record<string, unknown>;
  if (record.format !== BACKUP_FORMAT) {
    return err(
      "unsupported_format",
      "The file is not a QR visiting card backup.",
    );
  }
  if (
    typeof record.schemaVersion === "number" &&
    record.schemaVersion > SCHEMA_VERSION
  ) {
    return err(
      "future_schema_version",
      "This backup was created by a newer version of the app.",
    );
  }

  const parsedEnvelope = BackupEnvelopeSchema.safeParse(record);
  if (!parsedEnvelope.success) {
    return err("schema_invalid", "The backup file is not valid.", {
      fields: collectFields(parsedEnvelope.error),
    });
  }

  const envelope = parsedEnvelope.data;

  if (!envelope.includesLogos) {
    if (
      envelope.logos.length > 0 ||
      envelope.cards.some((card) => card.logoId !== null)
    ) {
      return err(
        "unexpected_logos",
        "This backup was created without logos but contains logo data.",
      );
    }
  }

  const cardIds = new Set<string>();
  for (const card of envelope.cards) {
    if (cardIds.has(card.id)) {
      return err("duplicate_id", "The backup contains duplicate card ids.");
    }
    cardIds.add(card.id);
  }

  const logoIds = new Set<string>();
  for (const logo of envelope.logos) {
    if (logoIds.has(logo.id)) {
      return err("duplicate_id", "The backup contains duplicate logo ids.");
    }
    logoIds.add(logo.id);
  }

  for (const logo of envelope.logos) {
    const inspected = inspectPngDataUrl(logo.dataUrl);
    if (!inspected.ok) {
      return err("logo_invalid", "A logo in the backup is not valid.");
    }
    if (
      inspected.data.width !== logo.width ||
      inspected.data.height !== logo.height ||
      inspected.data.byteSize !== logo.byteSize
    ) {
      return err(
        "logo_invalid",
        "A logo in the backup does not match its image header.",
      );
    }
  }

  const referencedLogoIds = new Set<string>();
  for (const card of envelope.cards) {
    if (card.logoId !== null) {
      if (!logoIds.has(card.logoId)) {
        return err(
          "missing_logo",
          "A card in the backup references a logo that is missing.",
        );
      }
      referencedLogoIds.add(card.logoId);
    }
  }

  for (const logoId of logoIds) {
    if (!referencedLogoIds.has(logoId)) {
      return err(
        "orphan_logo",
        "The backup contains a logo that no card uses.",
      );
    }
  }

  return ok(envelope);
}
