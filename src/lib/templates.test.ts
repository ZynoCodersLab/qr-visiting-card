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
});
