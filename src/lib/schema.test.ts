import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CARD_FIELD_LIMITS,
  CARD_KEY_PREFIX,
  CardExportSchema,
  CardRecordSchema,
  DEFAULT_CARD_VALUES,
  LIBRARY_HARD_LIMIT,
  LIBRARY_INDEX_KEY,
  LIBRARY_SOFT_LIMIT,
  LOGO_DB_NAME,
  LOGO_STORE_NAME,
  LibraryIndexSchema,
  LogoRecordSchema,
  MAX_BACKUP_BYTES,
  MAX_LOGO_DATA_URL_LENGTH,
  MAX_LOGO_OUTPUT_DIMENSION,
  MAX_LOGO_RAW_BYTES,
  MAX_LOGO_SOURCE_DIMENSION,
  MAX_LOGO_STORED_BYTES,
  SCHEMA_VERSION,
  STORAGE_KEY_PREFIX,
  createDefaultCard,
  deriveErrorCorrection,
  getDisplayTitle,
  normalizeWebsiteUrl,
  sanitizeOriginalFilename,
  validateCardForExport,
  type CardRecord,
  type LogoRecord,
} from "@/lib/schema";

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const ID_C = "33333333-3333-4333-8333-333333333333";
const NOW = "2026-01-02T03:04:05.000Z";

function makeCard(overrides: Partial<CardRecord> = {}): CardRecord {
  return {
    ...createDefaultCard({ id: ID_A, now: NOW }),
    ...overrides,
  };
}

function makeLogo(overrides: Partial<LogoRecord> = {}): LogoRecord {
  return {
    schemaVersion: 1,
    id: ID_C,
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

describe("pure domain module imports", () => {
  // covers: AC-1
  it("keeps schema, backup, PNG, JSON, and id modules free of React and DOM-only imports", () => {
    const files = [
      "schema.ts",
      "backup.ts",
      "png-header.ts",
      "safe-json.ts",
      "id.ts",
      "result.ts",
    ];
    for (const file of files) {
      const source = readFileSync(
        resolve(process.cwd(), "src/lib", file),
        "utf8",
      );
      const imports = [...source.matchAll(/from\s+["']([^"']+)["']/g)].map(
        (match) => match[1],
      );
      for (const specifier of imports) {
        expect(specifier).not.toMatch(/^(react|react-dom|next)(\/|$)/);
      }
    }
  });
});

describe("createDefaultCard", () => {
  // covers: AC-2
  it("seeds a minimal-light US card with injected id and clock", () => {
    const card = createDefaultCard({ id: ID_A, now: () => NOW });
    expect(card).toEqual({
      schemaVersion: 1,
      id: ID_A,
      createdAt: NOW,
      updatedAt: NOW,
      ...DEFAULT_CARD_VALUES,
    });
    expect(card.templateId).toBe("minimal-light");
    expect(card.cardSize).toBe("us");
    expect(CardRecordSchema.safeParse(card).success).toBe(true);
  });

  // covers: AC-2
  it("is valid for CardRecordSchema without storing derived values", () => {
    const card = createDefaultCard();
    expect("displayTitle" in card).toBe(false);
    expect("errorCorrectionLevel" in card).toBe(false);
  });

  // covers: AC-2
  it("derives error correction from logo presence", () => {
    expect(deriveErrorCorrection({ logoId: null })).toBe("M");
    expect(deriveErrorCorrection({ logoId: ID_C })).toBe("H");
  });

  // covers: AC-2
  it("derives display titles in priority order", () => {
    expect(getDisplayTitle({ label: "  Work  ", fullName: "Ada" })).toBe(
      "Work",
    );
    expect(getDisplayTitle({ label: "  ", fullName: "  Ada Lovelace " })).toBe(
      "Ada Lovelace",
    );
    expect(getDisplayTitle({ label: "", fullName: "" })).toBe("Untitled card");
  });
});

describe("sanitizeOriginalFilename", () => {
  // covers: AC-6
  it("removes control characters and path separators", () => {
    expect(sanitizeOriginalFilename("../a\\b/\u0000logo.png")).toBe(
      "..ablogo.png",
    );
  });

  // covers: AC-6
  it("truncates to 120 characters and falls back to logo.png", () => {
    expect(sanitizeOriginalFilename("a".repeat(200))).toHaveLength(120);
    expect(sanitizeOriginalFilename(" / ")).toBe("logo.png");
    expect(sanitizeOriginalFilename("")).toBe("logo.png");
  });
});

describe("normalizeWebsiteUrl", () => {
  // covers: AC-3
  it("normalizes bare hosts to https URLs", () => {
    expect(normalizeWebsiteUrl("")).toEqual({
      ok: true,
      data: "",
      warnings: [],
    });
    expect(normalizeWebsiteUrl("  example.com ")).toMatchObject({
      ok: true,
      data: "https://example.com/",
    });
    expect(normalizeWebsiteUrl("HTTP://Example.com/path")).toMatchObject({
      ok: true,
      data: "http://example.com/path",
    });
    expect(normalizeWebsiteUrl("localhost:3000")).toMatchObject({
      ok: true,
      data: "https://localhost:3000/",
    });
  });

  // covers: AC-3
  it("rejects unsafe or malformed URLs", () => {
    const invalid = [
      "javascript:alert(1)",
      "ftp://example.com",
      "//example.com",
      "https:example.com",
      "https://user:pass@example.com",
      "http://localhost:99999",
      "intranet",
      "exa mple.com",
      "https://example.com/" + "a".repeat(2048),
    ];
    for (const raw of invalid) {
      const result = normalizeWebsiteUrl(raw);
      expect(result.ok, raw).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("invalid_website");
      }
    }
  });
});

describe("schemas", () => {
  // covers: AC-3, AC-9
  it("CardRecordSchema strips unknown keys and normalizes colors", () => {
    const parsed = CardRecordSchema.parse({
      ...makeCard(),
      accentColor: "#abcdef",
      backgroundColor: "#012345",
      extra: "drop me",
    });
    expect(parsed.accentColor).toBe("#ABCDEF");
    expect(parsed.backgroundColor).toBe("#012345");
    expect("extra" in parsed).toBe(false);
  });

  // covers: AC-3, AC-9
  it("CardRecordSchema rejects wrong versions and invalid bounds", () => {
    expect(
      CardRecordSchema.safeParse({ ...makeCard(), schemaVersion: 2 }).success,
    ).toBe(false);
    expect(
      CardRecordSchema.safeParse({ ...makeCard(), cornerRadius: 25 }).success,
    ).toBe(false);
    expect(
      CardRecordSchema.safeParse({ ...makeCard(), id: "not-a-uuid" }).success,
    ).toBe(false);
  });

  // covers: AC-4, AC-5
  it("LibraryIndexSchema enforces unique ids and active membership", () => {
    const base = {
      schemaVersion: 1,
      activeCardId: ID_A,
      cardIds: [ID_A, ID_B],
      exportLayout: "single",
      updatedAt: NOW,
    };
    expect(LibraryIndexSchema.safeParse(base).success).toBe(true);
    expect(
      LibraryIndexSchema.safeParse({
        ...base,
        cardIds: [ID_A, ID_A],
      }).success,
    ).toBe(false);
    expect(
      LibraryIndexSchema.safeParse({
        ...base,
        activeCardId: ID_C,
      }).success,
    ).toBe(false);
  });

  // covers: AC-6
  it("LogoRecordSchema enforces PNG, dimension, and byte bounds", () => {
    expect(LogoRecordSchema.safeParse(makeLogo()).success).toBe(true);
    expect(
      LogoRecordSchema.safeParse({ ...makeLogo(), mimeType: "image/jpeg" })
        .success,
    ).toBe(false);
    expect(
      LogoRecordSchema.safeParse({ ...makeLogo(), width: 0 }).success,
    ).toBe(false);
    expect(
      LogoRecordSchema.safeParse({ ...makeLogo(), height: 513 }).success,
    ).toBe(false);
    expect(
      LogoRecordSchema.safeParse({ ...makeLogo(), byteSize: 524289 }).success,
    ).toBe(false);
    expect(
      LogoRecordSchema.safeParse({ ...makeLogo(), dataUrl: "x".repeat(699075) })
        .success,
    ).toBe(false);
  });

  // covers: AC-3
  it("CardExportSchema trims fields and validates contact details", () => {
    const valid = CardExportSchema.safeParse({
      ...makeCard(),
      label: "  Work ",
      fullName: "  Ada Lovelace ",
      phone: " +1 (555) 010-2000 ",
      email: " ada@example.com ",
      website: "example.com",
      organization: " Analytical Engines ",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.fullName).toBe("Ada Lovelace");
      expect(valid.data.phone).toBe("+1 (555) 010-2000");
      expect(valid.data.website).toBe("https://example.com/");
      expect(valid.data.label).toBe("Work");
    }

    const invalidCases = [
      { fullName: "" },
      { phone: "1234" },
      { phone: "call-me-now" },
      { email: "not-an-email" },
      { website: "javascript:alert(1)" },
    ];
    for (const override of invalidCases) {
      const result = CardExportSchema.safeParse({
        ...makeCard(),
        fullName: "Ada",
        phone: "+1 555 010 2000",
        ...override,
      });
      expect(result.success, JSON.stringify(override)).toBe(false);
    }
  });

  // covers: AC-3, AC-12
  it("validateCardForExport reports field paths without raw contact values", () => {
    const secretName = `Alice Secret ${"x".repeat(120)}`;
    const secretPhone = "abc-not-a-phone";
    const result = validateCardForExport(
      makeCard({ fullName: secretName, phone: secretPhone }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("validation_failed");
      expect(result.error.fields?.fullName).toBeDefined();
      expect(result.error.fields?.phone).toBeDefined();
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain(secretName);
      expect(serialized).not.toContain(secretPhone);
    }
  });
});

describe("contract constants", () => {
  it("locks the schema version, storage keys, limits, and logo caps", () => {
    // covers: AC-1, AC-4, AC-6, AC-7
    expect(SCHEMA_VERSION).toBe(1);
    expect(STORAGE_KEY_PREFIX).toBe("qr-visiting-card:");
    expect(LIBRARY_INDEX_KEY).toBe("qr-visiting-card:library:v1");
    expect(CARD_KEY_PREFIX).toBe("qr-visiting-card:card:v1:");
    expect(LOGO_DB_NAME).toBe("qr-visiting-card");
    expect(LOGO_STORE_NAME).toBe("logos");
    expect(LIBRARY_SOFT_LIMIT).toBe(50);
    expect(LIBRARY_HARD_LIMIT).toBe(100);
    expect(MAX_LOGO_RAW_BYTES).toBe(5 * 1024 * 1024);
    expect(MAX_LOGO_SOURCE_DIMENSION).toBe(4096);
    expect(MAX_LOGO_OUTPUT_DIMENSION).toBe(512);
    expect(MAX_LOGO_STORED_BYTES).toBe(512 * 1024);
    expect(MAX_LOGO_DATA_URL_LENGTH).toBe(699074);
    expect(MAX_BACKUP_BYTES).toBe(25 * 1024 * 1024);
  });
});

describe("field limits and edge cases", () => {
  it("accepts stored partial drafts with empty fields", () => {
    // covers: AC-2, AC-3
    const draft = createDefaultCard({ id: ID_A, now: NOW });
    expect(CardRecordSchema.safeParse(draft).success).toBe(true);
    expect(
      CardRecordSchema.safeParse(makeCard({ label: "draft" })).success,
    ).toBe(true);
  });

  it("enforces each stored field maximum and accepts the exact maximum", () => {
    // covers: AC-3
    const fields = {
      label: "a",
      fullName: "a",
      phone: "1",
      organization: "a",
      jobTitle: "a",
      email: "a",
      website: "a",
      address: "a",
      note: "a",
    } as const;
    expect(CARD_FIELD_LIMITS).toEqual({
      label: 80,
      fullName: 120,
      phone: 40,
      organization: 120,
      jobTitle: 120,
      email: 254,
      website: 2048,
      address: 240,
      note: 200,
    });
    for (const [field, max] of Object.entries(CARD_FIELD_LIMITS)) {
      const value = fields[field as keyof typeof fields].repeat(max);
      expect(
        CardRecordSchema.safeParse(makeCard({ [field]: value })).success,
        `${field} max`,
      ).toBe(true);
      expect(
        CardRecordSchema.safeParse(makeCard({ [field]: `${value}x` })).success,
        `${field} over max`,
      ).toBe(false);
    }
  });

  it("accepts exact export limits and rejects one character past them", () => {
    // covers: AC-3
    const maxEmail = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(58)}.co`;
    expect(maxEmail).toHaveLength(254);
    const validCard = makeCard({
      label: "a".repeat(CARD_FIELD_LIMITS.label),
      fullName: "a".repeat(CARD_FIELD_LIMITS.fullName),
      phone: `+${"1".repeat(CARD_FIELD_LIMITS.phone - 1)}`,
      organization: "a".repeat(CARD_FIELD_LIMITS.organization),
      jobTitle: "a".repeat(CARD_FIELD_LIMITS.jobTitle),
      email: maxEmail,
      website: `https://example.com/${"a".repeat(CARD_FIELD_LIMITS.website - 20)}`,
      address: "a".repeat(CARD_FIELD_LIMITS.address),
      note: "a".repeat(CARD_FIELD_LIMITS.note),
    });
    expect(validCard.website).toHaveLength(2048);
    expect(CardExportSchema.safeParse(validCard).success).toBe(true);

    const invalidCards = [
      { label: "a".repeat(81) },
      { fullName: "a".repeat(121) },
      { phone: `+${"1".repeat(40)}` },
      { organization: "a".repeat(121) },
      { jobTitle: "a".repeat(121) },
      { email: `${maxEmail}x` },
      { website: `https://example.com/${"a".repeat(2029)}` },
      { address: "a".repeat(241) },
      { note: "a".repeat(201) },
    ];
    for (const override of invalidCards) {
      expect(
        CardExportSchema.safeParse({ ...validCard, ...override }).success,
        JSON.stringify(Object.keys(override)),
      ).toBe(false);
    }
  });

  it("validates phone characters and minimum digit count", () => {
    // covers: AC-3
    for (const phone of [
      "1234",
      "-----",
      "+1 (555) 010-2000 x12",
      "12345abc",
    ]) {
      expect(
        CardExportSchema.safeParse({ ...makeCard(), fullName: "Ada", phone })
          .success,
        phone,
      ).toBe(false);
    }
    for (const phone of ["12345", "+1 (555) 010-2000", "+44 20 7946 0958"]) {
      expect(
        CardExportSchema.safeParse({ ...makeCard(), fullName: "Ada", phone })
          .success,
        phone,
      ).toBe(true);
    }
  });

  it("rejects additional unsafe schemes and malformed website forms", () => {
    // covers: AC-3
    for (const raw of [
      "data:image/png;base64,AAAA",
      "data:80/x",
      "javascript:123",
      "vbscript:msgbox",
      "file:///etc/passwd",
      "mailto:ada@example.com",
      "tel:+15550102000",
      "unknown:thing",
      "http://localhost:70000",
      "https://example.com:abc/path",
    ]) {
      const result = normalizeWebsiteUrl(raw);
      expect(result.ok, raw).toBe(false);
    }
  });

  it("accepts corner radius and color boundaries", () => {
    // covers: AC-3
    for (const cornerRadius of [0, 24]) {
      expect(
        CardRecordSchema.safeParse(makeCard({ cornerRadius })).success,
      ).toBe(true);
    }
    for (const cornerRadius of [-1, 25, 1.5]) {
      expect(
        CardRecordSchema.safeParse(makeCard({ cornerRadius })).success,
      ).toBe(false);
    }
    const parsed = CardRecordSchema.parse(makeCard({ accentColor: "#aBcDeF" }));
    expect(parsed.accentColor).toBe("#ABCDEF");
    for (const accentColor of ["abcdef", "#abc", "#GGGGGG", "#1234567"]) {
      expect(
        CardRecordSchema.safeParse(makeCard({ accentColor })).success,
      ).toBe(false);
    }
  });

  it("accepts exact logo caps and rejects one past each cap", () => {
    // covers: AC-6
    const atCap = makeLogo({
      width: 512,
      height: 512,
      byteSize: 524288,
      dataUrl: "x".repeat(MAX_LOGO_DATA_URL_LENGTH),
      originalName: "a".repeat(120),
    });
    expect(LogoRecordSchema.safeParse(atCap).success).toBe(true);

    for (const override of [
      { width: 513 },
      { height: 513 },
      { width: 0 },
      { height: 0 },
      { byteSize: 0 },
      { byteSize: 524289 },
      { dataUrl: "x".repeat(MAX_LOGO_DATA_URL_LENGTH + 1) },
      { originalName: "a".repeat(121) },
    ]) {
      expect(
        LogoRecordSchema.safeParse({ ...makeLogo(), ...override }).success,
        JSON.stringify(Object.keys(override)),
      ).toBe(false);
    }
  });

  it("does not echo raw website or email values in export validation errors", () => {
    // covers: AC-12
    const secretWebsite = `javascript:secret-${"z".repeat(30)}`;
    const secretEmail = `not-an-email-secret-${"e".repeat(30)}`;
    const result = validateCardForExport(
      makeCard({
        fullName: "Ada",
        phone: "+1 555 010 2000",
        website: secretWebsite,
        email: secretEmail,
        note: "safe",
      }),
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.fields?.website).toBeDefined();
      expect(result.error.fields?.email).toBeDefined();
      const serialized = JSON.stringify(result);
      expect(serialized).not.toContain(secretWebsite);
      expect(serialized).not.toContain(secretEmail);
    }
  });
});
