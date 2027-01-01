import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyThemeToDocument,
  ThemeProvider,
  useTheme,
} from "@/components/theme/theme-provider";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { THEME_STORAGE_KEY } from "@/lib/theme";

function ThemeProbe() {
  const { preference, resolvedTheme, setPreference } = useTheme();
  return (
    <div>
      <span data-testid="preference">{preference}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <button type="button" onClick={() => setPreference("dark")}>
        Set dark
      </button>
      <button type="button" onClick={() => setPreference("light")}>
        Set light
      </button>
      <button type="button" onClick={() => setPreference("system")}>
        Set system
      </button>
    </div>
  );
}

function setSystemDark(matches: boolean) {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mql = {
    matches,
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: (
      _type: string,
      listener: (event: MediaQueryListEvent) => void,
    ) => listeners.add(listener),
    removeEventListener: (
      _type: string,
      listener: (event: MediaQueryListEvent) => void,
    ) => listeners.delete(listener),
    addListener: (listener: (event: MediaQueryListEvent) => void) =>
      listeners.add(listener),
    removeListener: (listener: (event: MediaQueryListEvent) => void) =>
      listeners.delete(listener),
    dispatchEvent: () => true,
    trigger: (next: boolean) => {
      mql.matches = next;
      for (const listener of listeners) {
        listener({ matches: next } as MediaQueryListEvent);
      }
    },
  };
  window.matchMedia = vi.fn(() => mql as unknown as MediaQueryList);
  return mql;
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  document.documentElement.removeAttribute("style");
  document.head
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((node) => node.remove());
});

describe("ThemeProvider", () => {
  it("syncs stored preference, document class, colorScheme, and theme-color", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
    setSystemDark(false);

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("preference")).toHaveTextContent("dark");
    });
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(meta).toHaveAttribute("content", "#0B1120");
  });

  it("registers one media listener set per provider", () => {
    const media = setSystemDark(false);
    const mediaAdd = vi.spyOn(media, "addEventListener");
    const storageAdd = vi.spyOn(window, "addEventListener");

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(mediaAdd).toHaveBeenCalledTimes(1);
    expect(
      storageAdd.mock.calls.filter(([type]) => type === "storage"),
    ).toHaveLength(1);
  });

  it("updates every theme-color meta tag for the resolved theme", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    setSystemDark(false);
    const lightMeta = document.createElement("meta");
    lightMeta.setAttribute("name", "theme-color");
    lightMeta.setAttribute("media", "(prefers-color-scheme: light)");
    const darkMeta = document.createElement("meta");
    darkMeta.setAttribute("name", "theme-color");
    darkMeta.setAttribute("media", "(prefers-color-scheme: dark)");
    document.head.append(lightMeta, darkMeta);

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(lightMeta).toHaveAttribute("content", "#0B1120");
    });
    expect(darkMeta).toHaveAttribute("content", "#0B1120");
  });

  it("falls back to system preference when storage is blocked", async () => {
    setSystemDark(true);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });

    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    });
    expect(document.documentElement).toHaveClass("dark");

    fireEvent.click(screen.getByRole("button", { name: "Set light" }));
    expect(screen.getByTestId("preference")).toHaveTextContent("light");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });

  it("updates for storage events and resets on key null while ignoring unrelated keys", async () => {
    setSystemDark(false);
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "dark",
          storageArea: window.localStorage,
        }),
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId("preference")).toHaveTextContent("dark");
    });
    expect(document.documentElement).toHaveClass("dark");
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      "#0B1120",
    );

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "qr-visiting-card:library:v1",
          newValue: "{}",
          storageArea: window.localStorage,
        }),
      );
    });
    expect(screen.getByTestId("preference")).toHaveTextContent("dark");

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: null,
          storageArea: window.localStorage,
        }),
      );
    });
    await waitFor(() => {
      expect(screen.getByTestId("preference")).toHaveTextContent("system");
    });
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      "content",
      "#F8FAFC",
    );
  });

  it("reacts to system color scheme changes", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "system");
    const media = setSystemDark(false);
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("resolved")).toHaveTextContent("light");
    });

    act(() => {
      media.trigger(true);
    });
    await waitFor(() => {
      expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    });
    expect(document.documentElement).toHaveClass("dark");
  });

  it("persists user selection through ThemeToggle menu", async () => {
    setSystemDark(false);
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Color theme" });
    expect(trigger).toBeInTheDocument();
    fireEvent.keyDown(trigger, { key: "Enter" });

    const darkItem = await screen.findByRole("menuitemradio", { name: "Dark" });
    fireEvent.click(darkItem);

    await waitFor(() => {
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    });
    expect(document.documentElement).toHaveClass("dark");
  });

  it("throws when useTheme is used outside the provider", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    expect(() => render(<ThemeProbe />)).toThrow(
      "useTheme must be used within ThemeProvider",
    );
    consoleError.mockRestore();
  });

  it("creates a theme-color meta tag when missing and reuses it on later changes", () => {
    applyThemeToDocument("dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    let metas = document.querySelectorAll('meta[name="theme-color"]');
    expect(metas).toHaveLength(1);
    expect(metas[0]).toHaveAttribute("content", "#0B1120");

    applyThemeToDocument("light");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("light");
    metas = document.querySelectorAll('meta[name="theme-color"]');
    expect(metas).toHaveLength(1);
    expect(metas[0]).toHaveAttribute("content", "#F8FAFC");
  });

  it("ignores storage events from a different storage area", async () => {
    setSystemDark(false);
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "dark",
          storageArea: window.sessionStorage,
        }),
      );
    });

    expect(screen.getByTestId("preference")).toHaveTextContent("system");
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("falls back to system when a storage event carries an invalid preference", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    setSystemDark(false);
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("preference")).toHaveTextContent("dark");
    });

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "sepia",
          storageArea: window.localStorage,
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("preference")).toHaveTextContent("system");
    });
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("resets to system when the theme key is cleared with a null new value", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    setSystemDark(false);
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("preference")).toHaveTextContent("dark");
    });

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: null,
          storageArea: window.localStorage,
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId("preference")).toHaveTextContent("system");
    });
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("keeps a blocked storage choice in memory when the system theme changes", async () => {
    const media = setSystemDark(true);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
    });

    fireEvent.click(screen.getByRole("button", { name: "Set light" }));
    expect(screen.getByTestId("preference")).toHaveTextContent("light");

    act(() => {
      media.trigger(false);
    });
    act(() => {
      media.trigger(true);
    });
    expect(screen.getByTestId("preference")).toHaveTextContent("light");
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });
});

describe("ThemeToggle", () => {
  it("exposes an accessible label and marks the active preference in the menu", async () => {
    const user = userEvent.setup();
    setSystemDark(false);
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Color theme" });
    await user.click(trigger);

    expect(
      await screen.findByRole("menuitemradio", { name: "System" }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      screen.getByRole("menuitemradio", { name: "Light" }),
    ).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute(
      "aria-checked",
      "false",
    );

    await user.click(screen.getByRole("menuitemradio", { name: "Light" }));
    await waitFor(() => {
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    });
    expect(document.documentElement).not.toHaveClass("dark");

    await user.click(trigger);
    expect(
      await screen.findByRole("menuitemradio", { name: "Light" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  it("opens from the keyboard and returns focus to the trigger on Escape", async () => {
    const user = userEvent.setup();
    setSystemDark(false);
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const trigger = screen.getByRole("button", { name: "Color theme" });
    await user.tab();
    expect(trigger).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(
      await screen.findByRole("menuitemradio", { name: "Dark" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("menuitemradio", { name: "Dark" }),
      ).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();
  });
});
