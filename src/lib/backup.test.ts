import { describe, expect, it } from "vitest";
import { parseBackupJson, serializeBackup } from "@/lib/backup";
import {
  BACKUP_FORMAT,
  MAX_BACKUP_BYTES,
  createDefaultCard,
  type BackupEnvelope,
  type CardRecord,
  type LogoRecord,
} from "@/lib/schema";

const NOW = "2026-01-02T03:04:05.000Z";
const CARD_ID = "11111111-1111-4111-8111-111111111111";
const SECOND_CARD_ID = "22222222-2222-4222-8222-222222222222";
const LOGO_ID = "33333333-3333-4333-8333-333333333333";

function uuidFor(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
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

function makeCard(overrides: Partial<CardRecord> = {}): CardRecord {
  return {
    ...createDefaultCard({ id: CARD_ID, now: NOW }),
    fullName: "Ada Lovelace",
    phone: "+1 555 010 2000",
    ...overrides,
  };
}

function makeLogo(overrides: Partial<LogoRecord> = {}): LogoRecord {
  const dataUrl = overrides.dataUrl ?? pngDataUrl();
  return {
    schemaVersion: 1,
    id: LOGO_ID,
    dataUrl,
    mimeType: "image/png",
    width: 64,
    height: 32,
    byteSize: 64,
    originalName: "logo.png",
    createdAt: NOW,
    ...overrides,
  };
}

function makeEnvelope(overrides: Partial<BackupEnvelope> = {}): BackupEnvelope {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: 1,
    scope: "library",
    exportedAt: NOW,
    includesLogos: true,
    exportLayout: "single",
    cards: [makeCard()],
    logos: [],
    ...overrides,
  };
}

function parseEnvelope(envelope: unknown) {
  return parseBackupJson(JSON.stringify(envelope));
}

describe("serializeBackup", () => {
  // covers: AC-7
  it("round trips a library backup and keeps only referenced logos", () => {
    const card = makeCard({ logoId: LOGO_ID });
    const usedLogo = makeLogo();
    const unusedLogo = makeLogo({
      id: "44444444-4444-4444-8444-444444444444",
    });
    const result = serializeBackup({
      scope: "library",
      cards: [card],
      logos: [usedLogo, unusedLogo],
      includesLogos: true,
      exportLayout: "a4-grid",
      now: NOW,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.data.filename).toBe(
      "qr-visiting-card-library-2026-01-02.json",
    );
    expect(result.warnings).toEqual([]);
    const envelope = JSON.parse(result.data.json) as BackupEnvelope;
    expect(envelope.logos.map((logo) => logo.id)).toEqual([LOGO_ID]);
    expect(envelope.exportLayout).toBe("a4-grid");
    expect(result.data.byteSize).toBe(
      new TextEncoder().encode(result.data.json).length,
    );
    expect(parseBackupJson(result.data.json)).toEqual({
      ok: true,
      data: envelope,
      warnings: [],
    });
  });

  // covers: AC-7
  it("builds single card filenames from a slugged display title", () => {
    const result = serializeBackup({
      scope: "card",
      cards: [
        makeCard({
          label: "  Café  Owner  ",
          fullName: "Ada",
        }),
      ],
      logos: [],
      includesLogos: true,
      now: "2026-05-06T00:00:00.000Z",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.filename).toBe(
        "qr-visiting-card-cafe-owner-2026-05-06.json",
      );
      const envelope = JSON.parse(result.data.json) as BackupEnvelope;
      expect("exportLayout" in envelope).toBe(false);
    }
  });

  // covers: AC-7
  it("falls back to untitled-card in single card filenames", () => {
    const result = serializeBackup({
      scope: "card",
      cards: [createDefaultCard({ id: CARD_ID, now: NOW })],
      logos: [],
      includesLogos: false,
      now: NOW,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.filename).toBe(
        "qr-visiting-card-untitled-card-2026-01-02.json",
      );
      expect(result.warnings.map((item) => item.code)).toContain(
        "incomplete-card-backup",
      );
    }
  });

  // covers: AC-7
  it("clears logoId and omits logos when includesLogos is false", () => {
    const card = makeCard({ logoId: LOGO_ID });
    const result = serializeBackup({
      scope: "library",
      cards: [card],
      logos: [],
      includesLogos: false,
      now: NOW,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const envelope = JSON.parse(result.data.json) as BackupEnvelope;
    expect(envelope.includesLogos).toBe(false);
    expect(envelope.logos).toEqual([]);
    expect(envelope.cards[0]!.logoId).toBeNull();
    expect(parseBackupJson(result.data.json).ok).toBe(true);
  });

  // covers: AC-7
  it("rejects a missing referenced logo when logos are included", () => {
    const result = serializeBackup({
      scope: "library",
      cards: [makeCard({ logoId: LOGO_ID })],
      logos: [],
      includesLogos: true,
      now: NOW,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("missing_referenced_logo");
    }
  });

  // covers: AC-7
  it("rejects invalid card counts for each scope", () => {
    const twoCards = [makeCard(), makeCard({ id: SECOND_CARD_ID })];
    const cardScope = serializeBackup({
      scope: "card",
      cards: twoCards,
      logos: [],
      includesLogos: false,
    });
    expect(!cardScope.ok && cardScope.error.code).toBe("invalid_backup_scope");

    const emptyLibrary = serializeBackup({
      scope: "library",
      cards: [],
      logos: [],
      includesLogos: false,
    });
    expect(!emptyLibrary.ok && emptyLibrary.error.code).toBe(
      "invalid_backup_scope",
    );
  });

  // covers: AC-7
  it("warns when a backup exceeds the import byte limit", () => {
    const bigDataUrl = pngDataUrl(64, 32, 512 * 1024);
    const cards: CardRecord[] = [];
    const logos: LogoRecord[] = [];
    for (let index = 0; index < 40; index += 1) {
      const cardId = uuidFor(index + 1);
      const logoId = uuidFor(index + 1000);
      cards.push(makeCard({ id: cardId, logoId }));
      logos.push(
        makeLogo({
          id: logoId,
          dataUrl: bigDataUrl,
          byteSize: 512 * 1024,
        }),
      );
    }
    const result = serializeBackup({
      scope: "library",
      cards,
      logos,
      includesLogos: true,
      now: NOW,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.byteSize).toBeGreaterThan(MAX_BACKUP_BYTES);
      expect(result.warnings.map((item) => item.code)).toContain(
        "backup-exceeds-import-limit",
      );
    }
  });
});

describe("parseBackupJson", () => {
  // covers: AC-7
  it("parses a valid backup", () => {
    const envelope = makeEnvelope({
      cards: [makeCard({ logoId: LOGO_ID })],
      logos: [makeLogo()],
    });
    const result = parseEnvelope(envelope);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.cards[0]!.logoId).toBe(LOGO_ID);
      expect(result.data.logos).toHaveLength(1);
    }
  });

  // covers: AC-7
  it("rejects oversized payloads before parsing", () => {
    const result = parseBackupJson(" ".repeat(MAX_BACKUP_BYTES + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("file_too_large");
    }
  });

  // covers: AC-7
  it("maps malformed JSON and unsafe keys to invalid_json", () => {
    for (const text of [
      "{broken",
      '{"format":"qr-visiting-card-backup","__proto__":{"x":1}}',
    ]) {
      const result = parseBackupJson(text);
      expect(!result.ok && result.error.code).toBe("invalid_json");
    }
  });

  // covers: AC-7, AC-9
  it("reports unsupported formats and future schema versions", () => {
    const wrongFormat = parseEnvelope({ ...makeEnvelope(), format: "other" });
    expect(!wrongFormat.ok && wrongFormat.error.code).toBe(
      "unsupported_format",
    );

    const future = parseEnvelope({ ...makeEnvelope(), schemaVersion: 2 });
    expect(!future.ok && future.error.code).toBe("future_schema_version");
  });

  // covers: AC-7
  it("reports schema_invalid with field paths", () => {
    const missingCards = parseEnvelope({
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      scope: "library",
      exportedAt: NOW,
      includesLogos: true,
    });
    expect(missingCards.ok).toBe(false);
    if (!missingCards.ok) {
      expect(missingCards.error.code).toBe("schema_invalid");
      expect(missingCards.error.fields?.cards).toBeDefined();
    }

    const cardScopeWithTwo = parseEnvelope(
      makeEnvelope({
        scope: "card",
        cards: [makeCard(), makeCard({ id: SECOND_CARD_ID })],
      }),
    );
    expect(!cardScopeWithTwo.ok && cardScopeWithTwo.error.code).toBe(
      "schema_invalid",
    );
  });

  // covers: AC-7
  it("rejects duplicate card or logo ids", () => {
    const duplicateCards = parseEnvelope(
      makeEnvelope({ cards: [makeCard(), makeCard()] }),
    );
    expect(!duplicateCards.ok && duplicateCards.error.code).toBe(
      "duplicate_id",
    );

    const logoA = makeLogo();
    const logoB = makeLogo();
    const duplicateLogos = parseEnvelope(
      makeEnvelope({
        cards: [makeCard({ logoId: LOGO_ID })],
        logos: [logoA, logoB],
      }),
    );
    expect(!duplicateLogos.ok && duplicateLogos.error.code).toBe(
      "duplicate_id",
    );
  });

  // covers: AC-6, AC-7
  it("rejects spoofed PNG bytes and header mismatches", () => {
    const spoofed = parseEnvelope(
      makeEnvelope({
        cards: [makeCard({ logoId: LOGO_ID })],
        logos: [
          makeLogo({
            dataUrl:
              "data:image/png;base64,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
          }),
        ],
      }),
    );
    expect(!spoofed.ok && spoofed.error.code).toBe("logo_invalid");

    const mismatched = parseEnvelope(
      makeEnvelope({
        cards: [makeCard({ logoId: LOGO_ID })],
        logos: [makeLogo({ width: 128 })],
      }),
    );
    expect(!mismatched.ok && mismatched.error.code).toBe("logo_invalid");
  });

  // covers: AC-7
  it("rejects logos when includesLogos is false", () => {
    const withLogoList = parseEnvelope(
      makeEnvelope({ includesLogos: false, logos: [makeLogo()] }),
    );
    expect(!withLogoList.ok && withLogoList.error.code).toBe(
      "unexpected_logos",
    );

    const withCardLogoId = parseEnvelope(
      makeEnvelope({
        includesLogos: false,
        cards: [makeCard({ logoId: LOGO_ID })],
        logos: [],
      }),
    );
    expect(!withCardLogoId.ok && withCardLogoId.error.code).toBe(
      "unexpected_logos",
    );
  });

  // covers: AC-7
  it("rejects missing and orphan logos", () => {
    const missing = parseEnvelope(
      makeEnvelope({
        cards: [makeCard({ logoId: LOGO_ID })],
        logos: [],
      }),
    );
    expect(!missing.ok && missing.error.code).toBe("missing_logo");

    const orphan = parseEnvelope(
      makeEnvelope({ cards: [makeCard()], logos: [makeLogo()] }),
    );
    expect(!orphan.ok && orphan.error.code).toBe("orphan_logo");
  });
});

describe("backup contract edges", () => {
  it("round trips card scope with one logo and strips unknown keys", () => {
    // covers: AC-7, AC-9
    const envelope = {
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      scope: "card",
      exportedAt: NOW,
      includesLogos: true,
      cards: [
        {
          ...makeCard({ logoId: LOGO_ID }),
          extraCard: "drop me",
          nested: { secret: true },
        },
      ],
      logos: [{ ...makeLogo(), extraLogo: "drop me" }],
      extraTop: "drop me",
    };
    const result = parseEnvelope(envelope);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.scope).toBe("card");
      expect(result.data.cards).toHaveLength(1);
      expect(result.data.logos).toHaveLength(1);
      expect("extraTop" in result.data).toBe(false);
      expect("extraCard" in result.data.cards[0]!).toBe(false);
      expect("extraLogo" in result.data.logos[0]!).toBe(false);
      expect("exportLayout" in result.data).toBe(false);
    }
  });

  it("rejects nested constructor and prototype keys as unsafe JSON", () => {
    // covers: AC-7
    for (const text of [
      JSON.stringify({
        ...makeEnvelope(),
        nested: JSON.parse('{"constructor":{"x":1}}'),
      }),
      JSON.stringify({
        ...makeEnvelope(),
        cards: [JSON.parse('{"prototype":{"x":1}}')],
      }),
    ]) {
      const result = parseBackupJson(text);
      expect(!result.ok && result.error.code).toBe("invalid_json");
    }
  });

  it("round trips an incomplete draft with a warning", () => {
    // covers: AC-2, AC-3, AC-7
    const draft = createDefaultCard({ id: CARD_ID, now: NOW });
    const result = serializeBackup({
      scope: "card",
      cards: [draft],
      logos: [],
      includesLogos: false,
      now: NOW,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.warnings.map((item) => item.code)).toContain(
      "incomplete-card-backup",
    );
    const parsed = parseBackupJson(result.data.json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.cards[0]).toEqual(draft);
    }
  });

  it("rejects logo headers whose height or byte size do not match the record", () => {
    // covers: AC-6, AC-7
    for (const override of [{ height: 64 }, { byteSize: 65 }]) {
      const result = parseEnvelope(
        makeEnvelope({
          cards: [makeCard({ logoId: LOGO_ID })],
          logos: [makeLogo(override)],
        }),
      );
      expect(!result.ok && result.error.code, JSON.stringify(override)).toBe(
        "logo_invalid",
      );
    }

    for (const override of [{ width: 0 }, { width: 513 }]) {
      const result = parseEnvelope(
        makeEnvelope({
          cards: [makeCard({ logoId: LOGO_ID })],
          logos: [makeLogo(override)],
        }),
      );
      expect(!result.ok && result.error.code, JSON.stringify(override)).toBe(
        "schema_invalid",
      );
    }
  });

  it("accepts exactly the import byte limit and rejects one byte more", () => {
    // covers: AC-7
    const base = JSON.stringify(
      makeEnvelope({
        cards: [makeCard()],
        logos: [],
      }),
    );
    const exact = base + " ".repeat(MAX_BACKUP_BYTES - base.length);
    expect(new TextEncoder().encode(exact).length).toBe(MAX_BACKUP_BYTES);
    expect(parseBackupJson(exact).ok).toBe(true);
    const tooLarge = parseBackupJson(`${exact} `);
    expect(!tooLarge.ok && tooLarge.error.code).toBe("file_too_large");
  });

  it("rejects invalid counts at both ends of each scope", () => {
    // covers: AC-5, AC-7
    const emptyCard = serializeBackup({
      scope: "card",
      cards: [],
      logos: [],
      includesLogos: false,
    });
    expect(!emptyCard.ok && emptyCard.error.code).toBe("invalid_backup_scope");

    const cards = Array.from({ length: 101 }, (_, index) =>
      makeCard({ id: uuidFor(index + 1) }),
    );
    const tooMany = serializeBackup({
      scope: "library",
      cards,
      logos: [],
      includesLogos: false,
    });
    expect(!tooMany.ok && tooMany.error.code).toBe("invalid_backup_scope");
  });

  it("never echoes raw contact or logo data in parse errors", () => {
    // covers: AC-12
    const secretEmail = `secret-contact-${"e".repeat(40)}`;
    const secretDataUrl = pngDataUrl(64, 32, 64);
    const invalidContact = parseEnvelope(
      makeEnvelope({
        cards: [makeCard({ email: secretEmail, fullName: "a".repeat(121) })],
        logos: [],
      }),
    );
    expect(invalidContact.ok).toBe(false);
    if (!invalidContact.ok) {
      expect(invalidContact.error.code).toBe("schema_invalid");
      const serialized = JSON.stringify(invalidContact);
      expect(serialized).not.toContain(secretEmail);
    }

    const invalidLogo = parseEnvelope(
      makeEnvelope({
        cards: [makeCard({ logoId: LOGO_ID })],
        logos: [makeLogo({ dataUrl: secretDataUrl, width: 99 })],
      }),
    );
    expect(invalidLogo.ok).toBe(false);
    if (!invalidLogo.ok) {
      const serialized = JSON.stringify(invalidLogo);
      expect(serialized).not.toContain(secretDataUrl);
      expect(serialized).not.toContain(secretDataUrl.slice(22));
    }
  });
});
