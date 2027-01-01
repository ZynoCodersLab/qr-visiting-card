import { describe, expect, it } from "vitest";
import { safeJsonParse } from "@/lib/safe-json";

describe("safeJsonParse", () => {
  // covers: AC-7
  it("parses plain JSON values", () => {
    const result = safeJsonParse('{"ok":true,"list":[1,2,3]}');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual({ ok: true, list: [1, 2, 3] });
    }
  });

  // covers: AC-7
  it("rejects invalid JSON without throwing", () => {
    const result = safeJsonParse("{not json");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("invalid_json");
    }
  });

  // covers: AC-7
  it("enforces the byte limit using UTF-8 length", () => {
    const text = `"${"\u00e9".repeat(10)}"`;
    const result = safeJsonParse(text, 15);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("file_too_large");
    }
  });

  // covers: AC-7
  it("rejects prototype pollution keys at any depth", () => {
    const cases = [
      '{"__proto__":{"polluted":true}}',
      '{"a":{"constructor":{"prototype":{"polluted":true}}}}',
      '{"prototype":{"x":1}}',
      '{"list":[{"__proto__":{"x":1}}]}',
    ];
    for (const text of cases) {
      const result = safeJsonParse(text);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("unsafe_json_key");
      }
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  // covers: AC-7
  it("handles deeply nested JSON iteratively", () => {
    let text = "1";
    for (let depth = 0; depth < 500; depth += 1) {
      text = `{"a":${text}}`;
    }
    const result = safeJsonParse(text);
    expect(result.ok).toBe(true);
  });

  // covers: AC-7
  it("returns invalid_json for non-string input", () => {
    const result = safeJsonParse(42 as unknown as string);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("invalid_json");
    }
  });
});
