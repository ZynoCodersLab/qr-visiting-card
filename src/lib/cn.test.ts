import { describe, expect, it } from "vitest";
import { cn } from "@/lib/cn";

describe("cn", () => {
  it("joins plain class names with single spaces", () => {
    expect(cn("flex", "items-center", "gap-2")).toBe("flex items-center gap-2");
  });

  it("returns an empty string when no truthy classes are given", () => {
    expect(cn()).toBe("");
    expect(cn(null, undefined, false, "", 0)).toBe("");
  });

  it("handles conditional objects and nested arrays", () => {
    expect(
      cn("flex", false && "hidden", ["p-2", ["rounded-control"]], {
        "items-center": true,
        hidden: false,
      }),
    ).toBe("flex p-2 rounded-control items-center");
  });

  it("keeps the last conflicting utility", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
    expect(cn("bg-canvas", "bg-surface")).toBe("bg-surface");
    expect(cn("text-ink", "text-ink-muted")).toBe("text-ink-muted");
  });

  it("treats custom typography sizes as a merge group", () => {
    expect(cn("text-page-title", "text-body")).toBe("text-body");
    expect(cn("text-section-title", "text-helper")).toBe("text-helper");
  });

  it("keeps a custom typography size alongside a text color", () => {
    expect(cn("text-page-title", "text-ink")).toBe("text-page-title text-ink");
    expect(cn("text-mono", "tabular-nums", "text-ink-muted")).toBe(
      "text-mono tabular-nums text-ink-muted",
    );
  });
});
