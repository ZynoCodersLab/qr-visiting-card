import { z } from "zod";
import { generateId } from "@/lib/id";
import { err, ok, type Result } from "@/lib/result";

export const SCHEMA_VERSION = 1 as const;

export const TEMPLATE_IDS = [
  "minimal-light",
  "midnight-dark",
  "rounded-modern",
  "framed-border",
  "soft-accent",
] as const;

export const VCARD_VERSIONS = ["3.0", "4.0"] as const;
export const CARD_SIZES = ["us", "eu"] as const;
export const EXPORT_LAYOUTS = ["single", "a4-grid", "letter-grid"] as const;
export const BACKUP_SCOPES = ["card", "library"] as const;

export const STORAGE_KEY_PREFIX = "qr-visiting-card:";
export const LIBRARY_INDEX_KEY = `${STORAGE_KEY_PREFIX}library:v${SCHEMA_VERSION}`;
export const CARD_KEY_PREFIX = `${STORAGE_KEY_PREFIX}card:v${SCHEMA_VERSION}:`;

export const LOGO_DB_NAME = "qr-visiting-card";
export const LOGO_STORE_NAME = "logos";

export const LIBRARY_SOFT_LIMIT = 50;
export const LIBRARY_HARD_LIMIT = 100;

export const MAX_LOGO_RAW_BYTES = 5 * 1024 * 1024;
export const MAX_LOGO_SOURCE_DIMENSION = 4096;
export const MAX_LOGO_OUTPUT_DIMENSION = 512;
export const MAX_LOGO_STORED_BYTES = 512 * 1024;
export const MAX_LOGO_DATA_URL_LENGTH =
  Math.ceil(MAX_LOGO_STORED_BYTES / 3) * 4 + 22;

export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;
export const BACKUP_FORMAT = "qr-visiting-card-backup";

export const DEFAULT_EXPORT_LAYOUT = "single" as const;

export const DEFAULT_CARD_VALUES = {
  label: "",
  vcardVersion: "3.0",
  fullName: "",
  phone: "",
  organization: "",
  jobTitle: "",
  email: "",
  website: "",
  address: "",
  note: "",
  templateId: "minimal-light",
  accentColor: "#111827",
  backgroundColor: "#FFFFFF",
  cornerRadius: 0,
  logoId: null,
  cardSize: "us",
  includeBleed: true,
  includeCropMarks: true,
} as const;

export const CARD_FIELD_LIMITS = {
  label: 80,
  fullName: 120,
  phone: 40,
  organization: 120,
  jobTitle: 120,
  email: 254,
  website: 2048,
  address: 240,
  note: 200,
} as const;

const hexColorSchema = z
  .string({ error: "Enter a color as #RRGGBB." })
  .regex(/^#[0-9a-fA-F]{6}$/, { error: "Enter a color as #RRGGBB." })
  .transform((value) => value.toUpperCase());

const storedText = (max: number, label: string) =>
  z
    .string({ error: `${label} must be text.` })
    .max(max, { error: `${label} must be ${max} characters or fewer.` });

const trimmedText = (max: number, label: string) =>
  z
    .string({ error: `${label} must be text.` })
    .trim()
    .max(max, { error: `${label} must be ${max} characters or fewer.` });

const cardRecordFields = {
  schemaVersion: z.literal(SCHEMA_VERSION, {
    error: "Unsupported schema version.",
  }),
  id: z.uuidv4({ error: "Card id must be a UUID v4." }),
  label: storedText(CARD_FIELD_LIMITS.label, "Label"),
  createdAt: z.iso.datetime({
    error: "Created date must be an ISO timestamp.",
  }),
  updatedAt: z.iso.datetime({
    error: "Updated date must be an ISO timestamp.",
  }),
  vcardVersion: z.enum(VCARD_VERSIONS, { error: "Unsupported vCard version." }),
  fullName: storedText(CARD_FIELD_LIMITS.fullName, "Full name"),
  phone: storedText(CARD_FIELD_LIMITS.phone, "Phone"),
  organization: storedText(CARD_FIELD_LIMITS.organization, "Organization"),
  jobTitle: storedText(CARD_FIELD_LIMITS.jobTitle, "Job title"),
  email: storedText(CARD_FIELD_LIMITS.email, "Email"),
  website: storedText(CARD_FIELD_LIMITS.website, "Website"),
  address: storedText(CARD_FIELD_LIMITS.address, "Address"),
  note: storedText(CARD_FIELD_LIMITS.note, "Note"),
  templateId: z.enum(TEMPLATE_IDS, { error: "Unsupported template." }),
  accentColor: hexColorSchema,
  backgroundColor: hexColorSchema,
  cornerRadius: z
    .int({ error: "Corner radius must be a whole number." })
    .min(0, { error: "Corner radius must be between 0 and 24." })
    .max(24, { error: "Corner radius must be between 0 and 24." }),
  logoId: z.uuidv4({ error: "Logo id must be a UUID v4." }).nullable(),
  cardSize: z.enum(CARD_SIZES, { error: "Unsupported card size." }),
  includeBleed: z.boolean({ error: "Include bleed must be true or false." }),
  includeCropMarks: z.boolean({
    error: "Include crop marks must be true or false.",
  }),
};

export const CardRecordSchema = z.object(cardRecordFields);

const WEBSITE_ERROR = "Enter a valid website URL.";

function normalizeWebsiteUrl(raw: string): Result<string, "invalid_website"> {
  if (typeof raw !== "string") {
    return err("invalid_website", WEBSITE_ERROR);
  }

  const trimmed = raw.trim();
  if (trimmed === "") {
    return ok("");
  }

  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return err("invalid_website", WEBSITE_ERROR);
  }

  if (trimmed.startsWith("//")) {
    return err("invalid_website", WEBSITE_ERROR);
  }

  const hasHttpScheme = /^https?:\/\//i.test(trimmed);
  if (!hasHttpScheme && /^https?:/i.test(trimmed)) {
    return err("invalid_website", WEBSITE_ERROR);
  }

  let candidate = trimmed;

  if (!hasHttpScheme) {
    const prefixMatch = /^([^/?#]+):(.*)$/.exec(trimmed);
    if (prefixMatch) {
      const prefix = prefixMatch[1]!;
      const rest = prefixMatch[2]!;
      const isHostLike =
        prefix.toLowerCase() === "localhost" || prefix.includes(".");
      if (!isHostLike) {
        return err("invalid_website", WEBSITE_ERROR);
      }

      const portMatch = /^(\d+)(?:$|[/?#])/.exec(rest);
      if (!portMatch) {
        return err("invalid_website", WEBSITE_ERROR);
      }
      const port = Number(portMatch[1]);
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        return err("invalid_website", WEBSITE_ERROR);
      }
    }

    candidate = `https://${trimmed}`;
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return err("invalid_website", WEBSITE_ERROR);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return err("invalid_website", WEBSITE_ERROR);
  }

  if (url.username !== "" || url.password !== "") {
    return err("invalid_website", WEBSITE_ERROR);
  }

  const hostname = url.hostname.toLowerCase();
  if (hostname !== "localhost" && !hostname.includes(".")) {
    return err("invalid_website", WEBSITE_ERROR);
  }

  const normalized = url.toString();
  if (normalized.length > CARD_FIELD_LIMITS.website) {
    return err("invalid_website", WEBSITE_ERROR);
  }

  return ok(normalized);
}

export { normalizeWebsiteUrl };

export const CardExportSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION, {
    error: "Unsupported schema version.",
  }),
  id: z.uuidv4({ error: "Card id must be a UUID v4." }),
  label: trimmedText(CARD_FIELD_LIMITS.label, "Label"),
  createdAt: z.iso.datetime({
    error: "Created date must be an ISO timestamp.",
  }),
  updatedAt: z.iso.datetime({
    error: "Updated date must be an ISO timestamp.",
  }),
  vcardVersion: z.enum(VCARD_VERSIONS, { error: "Unsupported vCard version." }),
  fullName: z
    .string({ error: "Name is required." })
    .trim()
    .min(1, { error: "Name is required." })
    .max(CARD_FIELD_LIMITS.fullName, {
      error: `Full name must be ${CARD_FIELD_LIMITS.fullName} characters or fewer.`,
    }),
  phone: z
    .string({ error: "Phone is required." })
    .trim()
    .min(5, { error: "Enter a valid phone number." })
    .max(CARD_FIELD_LIMITS.phone, {
      error: `Phone must be ${CARD_FIELD_LIMITS.phone} characters or fewer.`,
    })
    .regex(/^[+\d\s\-()]+$/, { error: "Enter a valid phone number." })
    .refine((value) => (value.match(/\d/g)?.length ?? 0) >= 5, {
      error: "Enter a valid phone number with at least 5 digits.",
    }),
  organization: trimmedText(CARD_FIELD_LIMITS.organization, "Organization"),
  jobTitle: trimmedText(CARD_FIELD_LIMITS.jobTitle, "Job title"),
  email: z
    .string({ error: "Email must be text." })
    .trim()
    .max(CARD_FIELD_LIMITS.email, {
      error: `Email must be ${CARD_FIELD_LIMITS.email} characters or fewer.`,
    })
    .refine((value) => value === "" || z.email().safeParse(value).success, {
      error: "Enter a valid email address.",
    }),
  website: z
    .string({ error: "Website must be text." })
    .trim()
    .transform((value, ctx) => {
      const normalized = normalizeWebsiteUrl(value);
      if (!normalized.ok) {
        ctx.issues.push({
          code: "custom",
          message: WEBSITE_ERROR,
          input: undefined,
        });
        return z.NEVER;
      }
      return normalized.data;
    })
    .pipe(
      z.union([
        z.literal(""),
        z.httpUrl({ error: WEBSITE_ERROR }).max(CARD_FIELD_LIMITS.website, {
          error: `Website must be ${CARD_FIELD_LIMITS.website} characters or fewer.`,
        }),
      ]),
    ),
  address: trimmedText(CARD_FIELD_LIMITS.address, "Address"),
  note: trimmedText(CARD_FIELD_LIMITS.note, "Note"),
  templateId: z.enum(TEMPLATE_IDS, { error: "Unsupported template." }),
  accentColor: hexColorSchema,
  backgroundColor: hexColorSchema,
  cornerRadius: z
    .int({ error: "Corner radius must be a whole number." })
    .min(0, { error: "Corner radius must be between 0 and 24." })
    .max(24, { error: "Corner radius must be between 0 and 24." }),
  logoId: z.uuidv4({ error: "Logo id must be a UUID v4." }).nullable(),
  cardSize: z.enum(CARD_SIZES, { error: "Unsupported card size." }),
  includeBleed: z.boolean({ error: "Include bleed must be true or false." }),
  includeCropMarks: z.boolean({
    error: "Include crop marks must be true or false.",
  }),
});

export const LibraryIndexSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION, {
      error: "Unsupported schema version.",
    }),
    activeCardId: z.uuidv4({ error: "Active card id must be a UUID v4." }),
    cardIds: z
      .array(z.uuidv4({ error: "Card ids must be UUID v4 values." }), {
        error: "Card ids must be a list.",
      })
      .min(1, { error: "The library must contain at least one card." })
      .max(LIBRARY_HARD_LIMIT, {
        error: `The library can hold at most ${LIBRARY_HARD_LIMIT} cards.`,
      }),
    exportLayout: z.enum(EXPORT_LAYOUTS, {
      error: "Unsupported export layout.",
    }),
    updatedAt: z.iso.datetime({
      error: "Updated date must be an ISO timestamp.",
    }),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    value.cardIds.forEach((cardId, index) => {
      if (seen.has(cardId)) {
        ctx.addIssue({
          code: "custom",
          path: ["cardIds", index],
          message: "Card ids must be unique.",
        });
      }
      seen.add(cardId);
    });
    if (!value.cardIds.includes(value.activeCardId)) {
      ctx.addIssue({
        code: "custom",
        path: ["activeCardId"],
        message: "Active card must be in the card list.",
      });
    }
  });

export const LogoRecordSchema = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION, {
    error: "Unsupported schema version.",
  }),
  id: z.uuidv4({ error: "Logo id must be a UUID v4." }),
  dataUrl: z
    .string({ error: "Logo data must be text." })
    .max(MAX_LOGO_DATA_URL_LENGTH, {
      error: "Logo data is larger than the allowed limit.",
    }),
  mimeType: z.literal("image/png", { error: "Logo must be a PNG image." }),
  width: z
    .int({ error: "Logo width must be a whole number." })
    .min(1, { error: "Logo width is outside the allowed range." })
    .max(MAX_LOGO_OUTPUT_DIMENSION, {
      error: "Logo width is outside the allowed range.",
    }),
  height: z
    .int({ error: "Logo height must be a whole number." })
    .min(1, { error: "Logo height is outside the allowed range." })
    .max(MAX_LOGO_OUTPUT_DIMENSION, {
      error: "Logo height is outside the allowed range.",
    }),
  byteSize: z
    .int({ error: "Logo size must be a whole number." })
    .min(1, { error: "Logo size is outside the allowed range." })
    .max(MAX_LOGO_STORED_BYTES, {
      error: "Logo size is outside the allowed range.",
    }),
  originalName: z
    .string({ error: "Logo name must be text." })
    .max(120, { error: "Logo name must be 120 characters or fewer." }),
  createdAt: z.iso.datetime({
    error: "Created date must be an ISO timestamp.",
  }),
});

export const BackupEnvelopeSchema = z
  .object({
    format: z.literal(BACKUP_FORMAT, {
      error: "Unsupported backup format.",
    }),
    schemaVersion: z.literal(SCHEMA_VERSION, {
      error: "Unsupported schema version.",
    }),
    scope: z.enum(BACKUP_SCOPES, { error: "Unsupported backup scope." }),
    exportedAt: z.iso.datetime({
      error: "Exported date must be an ISO timestamp.",
    }),
    includesLogos: z.boolean({ error: "Include logos must be true or false." }),
    exportLayout: z
      .enum(EXPORT_LAYOUTS, { error: "Unsupported export layout." })
      .optional(),
    cards: z
      .array(CardRecordSchema, { error: "Cards must be a list." })
      .min(1, { error: "A backup must contain at least one card." })
      .max(LIBRARY_HARD_LIMIT, {
        error: `A backup can hold at most ${LIBRARY_HARD_LIMIT} cards.`,
      }),
    logos: z.array(LogoRecordSchema, {
      error: "Logos must be a list.",
    }),
  })
  .superRefine((value, ctx) => {
    if (value.scope === "card" && value.cards.length !== 1) {
      ctx.addIssue({
        code: "custom",
        path: ["cards"],
        message: "A single card backup must contain exactly one card.",
      });
    }
  });

export type ExportLayout = (typeof EXPORT_LAYOUTS)[number];
export type BackupScope = (typeof BACKUP_SCOPES)[number];
export type TemplateId = (typeof TEMPLATE_IDS)[number];

export type LibraryIndex = z.infer<typeof LibraryIndexSchema>;
export type CardRecord = z.infer<typeof CardRecordSchema>;
export type ExportReadyCard = z.infer<typeof CardExportSchema>;
export type LogoRecord = z.infer<typeof LogoRecordSchema>;
export type BackupEnvelope = z.infer<typeof BackupEnvelopeSchema>;

export interface CreateDefaultCardOptions {
  id?: string;
  now?: string | (() => string);
  label?: string;
}

export function createDefaultCard(
  options: CreateDefaultCardOptions = {},
): CardRecord {
  const timestamp =
    typeof options.now === "function"
      ? options.now()
      : (options.now ?? new Date().toISOString());

  return {
    schemaVersion: SCHEMA_VERSION,
    id: options.id ?? generateId(),
    createdAt: timestamp,
    updatedAt: timestamp,
    ...DEFAULT_CARD_VALUES,
    label: options.label ?? DEFAULT_CARD_VALUES.label,
  };
}

export function deriveErrorCorrection(
  card: Pick<CardRecord, "logoId">,
): "H" | "M" {
  return card.logoId !== null ? "H" : "M";
}

export function getDisplayTitle(
  card: Pick<CardRecord, "label" | "fullName">,
): string {
  const label = card.label.trim();
  if (label !== "") {
    return label;
  }
  const fullName = card.fullName.trim();
  if (fullName !== "") {
    return fullName;
  }
  return "Untitled card";
}

export function sanitizeOriginalFilename(name: string): string {
  if (typeof name !== "string") {
    return "logo.png";
  }

  const sanitized = name
    .replace(/[\u0000-\u001f\u007f/\\]/g, "")
    .trim()
    .slice(0, 120);

  return sanitized.length > 0 ? sanitized : "logo.png";
}

export function validateCardForExport(
  card: CardRecord,
): Result<ExportReadyCard, "validation_failed"> {
  const result = CardExportSchema.safeParse(card);
  if (!result.success) {
    const flat = z.flattenError(result.error);
    const fields: Record<string, string[]> = {};
    for (const [field, messages] of Object.entries(flat.fieldErrors)) {
      if (messages && messages.length > 0) {
        fields[field] = messages;
      }
    }
    return err("validation_failed", "Some card fields need attention.", {
      fields,
    });
  }

  return ok(result.data);
}
