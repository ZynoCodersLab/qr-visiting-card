import { describe, expect, it } from "vitest";
import { normalizeBasePath, normalizeSiteUrl } from "@/lib/site-config";

describe("normalizeBasePath", () => {
  it("returns an empty string for missing or root values", () => {
    expect(normalizeBasePath(undefined)).toBe("");
    expect(normalizeBasePath("  ")).toBe("");
    expect(normalizeBasePath("/")).toBe("");
  });

  it("adds a leading slash and removes trailing slashes", () => {
    expect(normalizeBasePath("qr-card/")).toBe("/qr-card");
    expect(normalizeBasePath("/qr-card//")).toBe("/qr-card");
  });
});

describe("normalizeSiteUrl", () => {
  it("returns undefined for missing or invalid values", () => {
    expect(normalizeSiteUrl(undefined)).toBeUndefined();
    expect(normalizeSiteUrl("not a url")).toBeUndefined();
    expect(normalizeSiteUrl("ftp://example.com")).toBeUndefined();
  });

  it("normalizes a valid site URL", () => {
    expect(normalizeSiteUrl("https://example.com/path/?x=1#top")).toBe(
      "https://example.com/path",
    );
  });
});
