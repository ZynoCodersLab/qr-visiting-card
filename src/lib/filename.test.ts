import { describe, expect, it } from "vitest";
import { buildPngFilename } from "@/lib/filename";

describe("buildPngFilename", () => {
  it("normalizes case, diacritics, and punctuation into a slug", () => {
    expect(buildPngFilename("  José  Müller / O'Connor  ")).toBe(
      "jose-muller-o-connor-visiting-card.png",
    );
  });

  it("returns the fallback when no safe characters remain", () => {
    expect(buildPngFilename("")).toBe("visiting-card.png");
    expect(buildPngFilename("!!! --- ???")).toBe("visiting-card.png");
  });

  it("caps the name at 60 characters and trims a trailing hyphen", () => {
    const filename = buildPngFilename(`${"a".repeat(59)} bbbbb`);
    const base = filename.slice(0, -"-visiting-card.png".length);
    expect(base).toHaveLength(59);
    expect(base.endsWith("-")).toBe(false);
    expect(filename).toBe(`${"a".repeat(59)}-visiting-card.png`);

    const trailing = buildPngFilename(`${"a".repeat(60)} b`);
    expect(trailing).toBe(`${"a".repeat(60)}-visiting-card.png`);
  });
});
