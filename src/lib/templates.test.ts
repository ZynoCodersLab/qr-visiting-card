import { describe, expect, it } from "vitest";
import { DEFAULT_CARD_VALUES, TEMPLATE_IDS } from "@/lib/schema";
import {
  getCardFrameRadiusPx,
  getTemplate,
  TEMPLATE_LIST,
  TEMPLATES,
} from "@/lib/templates";

describe("card templates", () => {
  it("preserves TEMPLATE_IDS order", () => {
    expect(TEMPLATE_LIST.map((template) => template.id)).toEqual([
      ...TEMPLATE_IDS,
    ]);
  });

  it("maps minimal-light from DEFAULT_CARD_VALUES", () => {
    const minimal = TEMPLATES["minimal-light"];
    expect(minimal.accentColor).toBe(DEFAULT_CARD_VALUES.accentColor);
    expect(minimal.backgroundColor).toBe(DEFAULT_CARD_VALUES.backgroundColor);
    expect(minimal.cornerRadius).toBe(DEFAULT_CARD_VALUES.cornerRadius);
  });

  it("defines frame insets only for inset-hairline", () => {
    expect(TEMPLATES["framed-border"].frameInset).toEqual({
      insetPercent: 6,
      strokeWidthPxAt300Dpi: 4,
    });
    expect(TEMPLATES["minimal-light"].frameInset).toBeUndefined();
  });

  it("enforces a four module quiet zone on every preset", () => {
    for (const template of TEMPLATE_LIST) {
      expect(template.quietZoneMinModules).toBe(4);
    }
  });

  it("clamps frame radius and drops it with bleed", () => {
    expect(getCardFrameRadiusPx(16, true)).toBe(0);
    expect(getCardFrameRadiusPx(16, false)).toBe(16);
    expect(getCardFrameRadiusPx(99, false)).toBe(24);
    expect(getCardFrameRadiusPx(-4, false)).toBe(0);
    expect(getCardFrameRadiusPx(8.6, false)).toBe(9);
    expect(getCardFrameRadiusPx(Number.NaN, false)).toBe(0);
    expect(getCardFrameRadiusPx(Number.POSITIVE_INFINITY, false)).toBe(0);
  });

  it("returns strict template lookups and rejects unknown ids", () => {
    expect(getTemplate("midnight-dark").name).toBe("Midnight Dark");
    expect(() => getTemplate("unknown" as never)).toThrow(RangeError);
  });

  it.each([
    {
      id: "minimal-light",
      name: "Minimal Light",
      description: "Crisp white card with sharp black square modules",
      accentColor: "#111827",
      backgroundColor: "#FFFFFF",
      cornerRadius: 0,
      qr: {
        dotType: "square",
        cornerSquareType: "square",
        cornerDotType: "square",
      },
      frameStyle: "clean",
      logoCutoutShape: "square",
      cornerRadiusScalesQrDots: false,
    },
    {
      id: "midnight-dark",
      name: "Midnight Dark",
      description: "Deep slate card with bright modules and soft eyes",
      accentColor: "#F8FAFC",
      backgroundColor: "#0F172A",
      cornerRadius: 8,
      qr: {
        dotType: "square",
        cornerSquareType: "extra-rounded",
        cornerDotType: "dot",
      },
      frameStyle: "clean",
      logoCutoutShape: "rounded",
      cornerRadiusScalesQrDots: false,
    },
    {
      id: "rounded-modern",
      name: "Rounded Modern",
      description: "Off white card with dotted modules and rounded eyes",
      accentColor: "#1E293B",
      backgroundColor: "#F8FAFC",
      cornerRadius: 16,
      qr: {
        dotType: "dots",
        cornerSquareType: "extra-rounded",
        cornerDotType: "dot",
      },
      frameStyle: "soft-card",
      logoCutoutShape: "rounded",
      cornerRadiusScalesQrDots: true,
    },
    {
      id: "framed-border",
      name: "Framed Border",
      description: "White card with a thin inset cobalt hairline border",
      accentColor: "#1D4ED8",
      backgroundColor: "#FFFFFF",
      cornerRadius: 8,
      qr: {
        dotType: "square",
        cornerSquareType: "square",
        cornerDotType: "square",
      },
      frameStyle: "inset-hairline",
      logoCutoutShape: "square",
      cornerRadiusScalesQrDots: false,
    },
    {
      id: "soft-accent",
      name: "Soft Accent",
      description: "Pale blue tint with rounded navy modules and pill cutout",
      accentColor: "#1E3A8A",
      backgroundColor: "#EFF6FF",
      cornerRadius: 16,
      qr: {
        dotType: "rounded",
        cornerSquareType: "extra-rounded",
        cornerDotType: "dot",
      },
      frameStyle: "soft-card",
      logoCutoutShape: "pill",
      cornerRadiusScalesQrDots: true,
    },
  ] as const)("defines $id with the documented visual rules", (expected) => {
    const template = TEMPLATES[expected.id];
    expect(template).toMatchObject(expected);
    expect(template.frameInset === undefined).toBe(
      expected.frameStyle !== "inset-hairline",
    );
  });

  it("covers every TEMPLATE_IDS entry with a matching id and no extras", () => {
    expect(Object.keys(TEMPLATES).sort()).toEqual([...TEMPLATE_IDS].sort());
    for (const id of TEMPLATE_IDS) {
      expect(TEMPLATES[id].id).toBe(id);
    }
  });

  it("uses uppercase hex colors and at least 4.5:1 contrast for every preset", () => {
    for (const template of TEMPLATE_LIST) {
      expect(template.accentColor).toMatch(/^#[0-9A-F]{6}$/);
      expect(template.backgroundColor).toMatch(/^#[0-9A-F]{6}$/);
      expect(
        contrastRatio(template.accentColor, template.backgroundColor),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps every preset corner radius an integer within 0..24", () => {
    for (const template of TEMPLATE_LIST) {
      expect(Number.isInteger(template.cornerRadius)).toBe(true);
      expect(template.cornerRadius).toBeGreaterThanOrEqual(0);
      expect(template.cornerRadius).toBeLessThanOrEqual(24);
    }
  });

  it("returns the registered definition for every template id", () => {
    for (const id of TEMPLATE_IDS) {
      expect(getTemplate(id)).toBe(TEMPLATES[id]);
    }
  });

  it("throws a generic error that does not echo the rejected id", () => {
    let caught: unknown;
    try {
      getTemplate("private-card-id" as never);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RangeError);
    expect((caught as RangeError).message).toBe("Unknown card template");
    expect((caught as RangeError).message).not.toContain("private-card-id");
  });

  it("clamps frame radius at every boundary and rounds half up", () => {
    expect(getCardFrameRadiusPx(0, false)).toBe(0);
    expect(getCardFrameRadiusPx(24, false)).toBe(24);
    expect(getCardFrameRadiusPx(24.4, false)).toBe(24);
    expect(getCardFrameRadiusPx(24.5, false)).toBe(24);
    expect(getCardFrameRadiusPx(0.5, false)).toBe(1);
    expect(getCardFrameRadiusPx(-0.5, false)).toBe(0);
    expect(getCardFrameRadiusPx(Number.NEGATIVE_INFINITY, false)).toBe(0);
    expect(getCardFrameRadiusPx(Number.NaN, true)).toBe(0);
    expect(getCardFrameRadiusPx(24, true)).toBe(0);
  });
});

function channelToLinear(value: number): number {
  const channel = value / 255;
  return channel <= 0.03928
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (
    0.2126 * channelToLinear(r) +
    0.7152 * channelToLinear(g) +
    0.0722 * channelToLinear(b)
  );
}

function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );
  const darker = Math.min(
    relativeLuminance(foreground),
    relativeLuminance(background),
  );
  return (lighter + 0.05) / (darker + 0.05);
}
