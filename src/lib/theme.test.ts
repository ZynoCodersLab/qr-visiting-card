import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import {
  parseThemePreference,
  resolveTheme,
  THEME_INIT_SCRIPT,
  THEME_META_COLOR,
  THEME_STORAGE_KEY,
} from "@/lib/theme";

function createMeta() {
  const attributes: Record<string, string> = {};
  return {
    attributes,
    setAttribute(name: string, value: string) {
      attributes[name] = value;
    },
  };
}

function runBootScript(options: {
  stored: string | null;
  systemDark: boolean;
  throwOnRead?: boolean;
  existingMetas?: number;
}) {
  const classes = new Set<string>();
  const metas = Array.from({ length: options.existingMetas ?? 1 }, createMeta);
  const document = {
    documentElement: {
      classList: {
        toggle(name: string, force: boolean) {
          if (force) {
            classes.add(name);
          } else {
            classes.delete(name);
          }
        },
      },
      style: { colorScheme: "" },
    },
    querySelectorAll: () => metas,
    createElement: () => {
      const meta = createMeta();
      metas.push(meta);
      return meta;
    },
    head: { appendChild: () => undefined },
  };
  const localStorage = {
    getItem: () => {
      if (options.throwOnRead) {
        throw new Error("blocked");
      }
      return options.stored;
    },
  };
  runInNewContext(THEME_INIT_SCRIPT, {
    localStorage,
    document,
    window: {
      matchMedia: () => ({ matches: options.systemDark }),
    },
  });
  return {
    dark: classes.has("dark"),
    colorScheme: document.documentElement.style.colorScheme,
    metaColor: metas[0]?.attributes.content,
    metaColors: metas.map((meta) => meta.attributes.content),
  };
}

describe("theme helpers", () => {
  it("builds the storage key from the shared prefix", () => {
    expect(THEME_STORAGE_KEY).toBe("qr-visiting-card:theme:v1");
  });

  it("parses valid preferences and falls back to system", () => {
    expect(parseThemePreference("light")).toBe("light");
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("system")).toBe("system");
    expect(parseThemePreference("sepia")).toBe("system");
    expect(parseThemePreference(null)).toBe("system");
    expect(parseThemePreference(undefined)).toBe("system");
  });

  it("resolves explicit and system preferences", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("exposes meta colors per resolved theme", () => {
    expect(THEME_META_COLOR).toEqual({
      light: "#F8FAFC",
      dark: "#0B1120",
    });
  });

  it("keeps the boot script static and free of interpolation", () => {
    expect(THEME_INIT_SCRIPT).toContain(THEME_STORAGE_KEY);
    expect(THEME_INIT_SCRIPT).toContain("prefers-color-scheme: dark");
    expect(THEME_INIT_SCRIPT).toContain("colorScheme");
    expect(THEME_INIT_SCRIPT).toContain("theme-color");
  });

  it("applies the correct prepaint theme for each stored and system state", () => {
    expect(runBootScript({ stored: null, systemDark: false })).toEqual({
      dark: false,
      colorScheme: "light",
      metaColor: "#F8FAFC",
      metaColors: ["#F8FAFC"],
    });
    expect(runBootScript({ stored: null, systemDark: true })).toEqual({
      dark: true,
      colorScheme: "dark",
      metaColor: "#0B1120",
      metaColors: ["#0B1120"],
    });
    expect(runBootScript({ stored: "light", systemDark: true })).toEqual({
      dark: false,
      colorScheme: "light",
      metaColor: "#F8FAFC",
      metaColors: ["#F8FAFC"],
    });
    expect(runBootScript({ stored: "dark", systemDark: false })).toEqual({
      dark: true,
      colorScheme: "dark",
      metaColor: "#0B1120",
      metaColors: ["#0B1120"],
    });
    expect(
      runBootScript({ stored: "sepia", systemDark: true, throwOnRead: true }),
    ).toEqual({
      dark: true,
      colorScheme: "dark",
      metaColor: "#0B1120",
      metaColors: ["#0B1120"],
    });
  });

  it("updates every theme-color meta tag and creates one when missing", () => {
    expect(
      runBootScript({ stored: "dark", systemDark: false, existingMetas: 2 })
        .metaColors,
    ).toEqual(["#0B1120", "#0B1120"]);
    expect(
      runBootScript({ stored: "light", systemDark: true, existingMetas: 0 })
        .metaColors,
    ).toEqual(["#F8FAFC"]);
  });
});
