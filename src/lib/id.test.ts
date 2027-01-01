import { describe, expect, it } from "vitest";
import { generateId } from "@/lib/id";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("generateId", () => {
  // covers: AC-2
  it("returns a UUID v4 from the default secure source", () => {
    expect(generateId()).toMatch(UUID_V4);
  });

  // covers: AC-2
  it("prefers randomUUID when available", () => {
    const id = generateId({
      randomUUID: () => "11111111-1111-4111-8111-111111111111",
      getRandomValues: () => {
        throw new Error("should not be called");
      },
    });
    expect(id).toBe("11111111-1111-4111-8111-111111111111");
  });

  // covers: AC-2
  it("falls back to getRandomValues and sets version and variant bits", () => {
    const id = generateId({
      randomUUID: () => {
        throw new Error("unavailable");
      },
      getRandomValues: (array) => {
        for (let index = 0; index < array.length; index += 1) {
          array[index] = 0xff;
        }
        return array;
      },
    });
    expect(id).toMatch(UUID_V4);
    expect(id).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
  });

  // covers: AC-2
  it("throws when no secure random source exists", () => {
    expect(() => generateId({})).toThrow("No secure random source");
  });
});
