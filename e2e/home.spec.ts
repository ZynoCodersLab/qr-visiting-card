import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const THEME_KEY = "qr-visiting-card:theme:v1";
const JSQR_PATH = resolve("node_modules/jsqr/dist/jsQR.js");

async function downloadPng(page: Page) {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PNG" }).click();
  const download = await downloadPromise;
  const filePath = await download.path();
  if (!filePath) {
    throw new Error("Download did not produce a local file");
  }
  return {
    filename: download.suggestedFilename(),
    base64: readFileSync(filePath).toString("base64"),
  };
}

async function decodePngQr(page: Page, base64: string) {
  await page.addScriptTag({ path: JSQR_PATH });
  return page.evaluate(async (pngBase64) => {
    const binary = atob(pngBase64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    const blob = new Blob([bytes], { type: "image/png" });
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas 2D context unavailable");
    }
    context.drawImage(bitmap, 0, 0);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const decoder = (
      window as unknown as {
        jsQR?: (
          data: Uint8ClampedArray,
          width: number,
          height: number,
        ) => { data: string } | null;
      }
    ).jsQR;
    if (!decoder) {
      throw new Error("jsQR decoder unavailable");
    }
    const decoded = decoder(image.data, image.width, image.height);
    return {
      width: canvas.width,
      height: canvas.height,
      data: decoded?.data ?? null,
    };
  }, base64);
}

async function fillContactFields(page: Page) {
  await page.getByLabel(/Full name/).fill("Ada Lovelace");
  await page.getByLabel(/Phone/).fill("+1 (555) 123-4567");
  await page.getByLabel(/Organization/).fill("Analytical Engines");
  await page.getByLabel(/Job title/).fill("Mathematician");
  await page.getByLabel(/Email/).fill("ada@example.com");
  await page.getByLabel(/Website/).fill("example.com");
  await page.getByLabel(/Address/).fill("12 St James Square, London");
  await page.getByLabel(/Note/).fill("First programmer");
}

const VCARD_30 = [
  "BEGIN:VCARD",
  "VERSION:3.0",
  "N:Lovelace;Ada;;;",
  "FN:Ada Lovelace",
  "TEL;TYPE=CELL:+1 (555) 123-4567",
  "ORG:Analytical Engines",
  "TITLE:Mathematician",
  "EMAIL:ada@example.com",
  "URL:https://example.com/",
  "ADR:;;12 St James Square\\, London;;;;",
  "NOTE:First programmer",
  "END:VCARD",
].join("\r\n");

const VCARD_40 = [
  "BEGIN:VCARD",
  "VERSION:4.0",
  "N:Lovelace;Ada;;;",
  "FN:Ada Lovelace",
  "TEL;TYPE=cell;VALUE=uri:tel:+1555123-4567",
  "ORG:Analytical Engines",
  "TITLE:Mathematician",
  "EMAIL:ada@example.com",
  "URL:https://example.com/",
  "ADR:;;12 St James Square\\, London;;;;",
  "NOTE:First programmer",
  "END:VCARD",
].join("\r\n");

function collectPageHealth(page: Page) {
  const requestedUrls: string[] = [];
  const browserErrors: string[] = [];
  const badResponses: string[] = [];

  page.on("request", (request) => {
    requestedUrls.push(request.url());
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      browserErrors.push(message.text());
    }
  });
  page.on("pageerror", (error) => {
    browserErrors.push(error.message);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      badResponses.push(`${response.status()} ${response.url()}`);
    }
  });

  return { requestedUrls, browserErrors, badResponses };
}

test("home page renders with no external requests", async ({ page }) => {
  const health = collectPageHealth(page);
  const fontTypes: string[] = [];
  page.on("response", async (response) => {
    if (new URL(response.url()).pathname.endsWith(".woff2")) {
      const contentType = (await response.allHeaders())["content-type"] ?? "";
      fontTypes.push(contentType);
    }
  });

  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "QR Visiting Card" }),
  ).toBeVisible();
  await expect(page.locator("main")).toBeVisible();

  const main = page.getByRole("main");
  await expect(main.getByLabel(/Full name/)).toBeVisible();
  await expect(main.getByLabel(/Phone/)).toBeVisible();
  await expect(main.getByText("Live card preview")).toBeVisible();
  await expect(main.getByText("Saved locally")).toBeVisible();
  await expect(
    main.getByRole("button", { name: "Download PNG" }),
  ).toBeEnabled();
  await expect(main.getByRole("button", { name: "Reset" })).toBeEnabled();
  await expect(
    main.getByText(
      "Enter your name and phone number to generate your QR card.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "QR code preview" })).toHaveCount(
    0,
  );
  await expect(page.getByRole("link", { name: "Privacy" })).toHaveCount(0);
  await expect(
    page.getByText(
      "Runs in your browser with zero external requests after page load. Your details stay on this device.",
    ),
  ).toBeVisible();

  const origin = new URL(page.url()).origin;
  const externalUrls = health.requestedUrls.filter((url) => {
    const parsed = new URL(url);
    return parsed.protocol.startsWith("http") && parsed.origin !== origin;
  });

  expect(externalUrls).toEqual([]);
  expect(health.badResponses).toEqual([]);
  expect(health.browserErrors).toEqual([]);

  await page.evaluate(async () => {
    await Promise.all([
      document.fonts.load("15px inter"),
      document.fonts.load("400 13px jetbrainsMono"),
      document.fonts.load("500 13px jetbrainsMono"),
    ]);
  });
  const fontState = await page.evaluate(() => ({
    interLoaded: document.fonts.check("15px inter"),
    monoRegularLoaded: document.fonts.check("400 13px jetbrainsMono"),
    monoMediumLoaded: document.fonts.check("500 13px jetbrainsMono"),
    bodyFont: getComputedStyle(document.body).fontFamily,
  }));
  expect(fontState.interLoaded).toBe(true);
  expect(fontState.monoRegularLoaded).toBe(true);
  expect(fontState.monoMediumLoaded).toBe(true);
  expect(fontState.bodyFont.toLowerCase()).toContain("inter");
  await expect.poll(() => fontTypes.length).toBeGreaterThan(0);
  for (const contentType of fontTypes) {
    expect(contentType).toContain("font/woff2");
  }
});

test("applies stored dark theme before paint and persists changes", async ({
  page,
}) => {
  await page.addInitScript((key) => {
    if (window.localStorage.getItem(key) === null) {
      window.localStorage.setItem(key, "dark");
    }
  }, THEME_KEY);
  await page.emulateMedia({ colorScheme: "light" });

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect
    .poll(() =>
      page.evaluate(() => ({
        colorScheme: document.documentElement.style.colorScheme,
        meta: document
          .querySelector('meta[name="theme-color"]')
          ?.getAttribute("content"),
        metas: Array.from(
          document.querySelectorAll('meta[name="theme-color"]'),
          (meta) => meta.getAttribute("content"),
        ),
      })),
    )
    .toEqual({
      colorScheme: "dark",
      meta: "#0B1120",
      metas: ["#0B1120", "#0B1120"],
    });

  await page.getByRole("button", { name: "Color theme" }).click();
  await expect(
    page.getByRole("menuitemradio", { name: "Dark" }),
  ).toHaveAttribute("aria-checked", "true");
  await page.getByRole("menuitemradio", { name: "Light" }).click();

  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await expect
    .poll(() =>
      page.evaluate(
        (key) => ({
          stored: window.localStorage.getItem(key),
          colorScheme: document.documentElement.style.colorScheme,
          meta: document
            .querySelector('meta[name="theme-color"]')
            ?.getAttribute("content"),
        }),
        THEME_KEY,
      ),
    )
    .toEqual({ stored: "light", colorScheme: "light", meta: "#F8FAFC" });

  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
});

test("never applies prepaint dark class on a light theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript((key) => {
    window.localStorage.setItem(key, "light");
  }, THEME_KEY);

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  expect(
    await page.evaluate(() => ({
      colorScheme: document.documentElement.style.colorScheme,
      meta: document
        .querySelector('meta[name="theme-color"]')
        ?.getAttribute("content"),
      metas: Array.from(
        document.querySelectorAll('meta[name="theme-color"]'),
        (meta) => meta.getAttribute("content"),
      ),
    })),
  ).toEqual({
    colorScheme: "light",
    meta: "#F8FAFC",
    metas: ["#F8FAFC", "#F8FAFC"],
  });
});

test("declares light and dark theme-color metas for static dark mode", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    colorScheme: "dark",
    baseURL: "http://127.0.0.1:4173",
  });
  const page = await context.newPage();
  try {
    await page.goto("/");
    await expect(
      page.locator(
        'meta[name="theme-color"][media="(prefers-color-scheme: dark)"]',
      ),
    ).toHaveAttribute("content", "#0B1120");
    await expect(
      page.locator(
        'meta[name="theme-color"][media="(prefers-color-scheme: light)"]',
      ),
    ).toHaveAttribute("content", "#F8FAFC");
  } finally {
    await context.close();
  }
});

test("syncs theme across tabs and resets on cleared storage", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const secondPage = await context.newPage();
  await secondPage.emulateMedia({ colorScheme: "light" });

  try {
    await page.getByRole("button", { name: "Color theme" }).click();
    await page.getByRole("menuitemradio", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    await secondPage.goto("/");
    await expect(secondPage.locator("html")).toHaveClass(/\bdark\b/);

    await secondPage.getByRole("button", { name: "Color theme" }).click();
    await secondPage.getByRole("menuitemradio", { name: "Light" }).click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

    await secondPage.evaluate(() => window.localStorage.clear());
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  } finally {
    await secondPage.close();
  }
});

test("uses in-memory theme fallback when storage is blocked", async ({
  page,
}) => {
  const health = collectPageHealth(page);
  await page.addInitScript(() => {
    const fail = () => {
      throw new DOMException("Storage is blocked", "SecurityError");
    };
    Storage.prototype.getItem = fail;
    Storage.prototype.setItem = fail;
  });
  await page.emulateMedia({ colorScheme: "dark" });

  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  await page.getByRole("button", { name: "Color theme" }).click();
  await page.getByRole("menuitemradio", { name: "Light" }).click();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await expect(page.getByText("Primary Contact")).toBeVisible();
  await expect(page.getByText("Changes kept for this session")).toBeVisible();

  expect(health.browserErrors).toEqual([]);
  expect(health.badResponses).toEqual([]);
});

test("uses two accessible panes on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");

  const header = page.locator("header");
  await expect(header).toBeVisible();
  expect((await header.boundingBox())?.height).toBe(56);

  await expect(
    page.getByRole("tablist", { name: "Workspace view" }),
  ).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "Primary Contact" }),
  ).toBeVisible();
  await expect(page.getByText("Live card preview")).toBeVisible();

  const layout = await page.evaluate(() => {
    const panels = Array.from(
      document.querySelectorAll<HTMLElement>('#main-content [role="tabpanel"]'),
    );
    const editPanel = panels.find((panel) =>
      panel.textContent?.includes("Primary Contact"),
    );
    const previewPanel = panels.find((panel) =>
      panel.textContent?.includes("Live card preview"),
    );
    const leftColumn = editPanel?.parentElement;
    const rightColumn = previewPanel?.parentElement;
    const stage = previewPanel?.querySelector<HTMLElement>(".bg-dot-grid");
    return {
      editDisplay: editPanel ? getComputedStyle(editPanel).display : null,
      previewDisplay: previewPanel
        ? getComputedStyle(previewPanel).display
        : null,
      leftWidth: leftColumn?.getBoundingClientRect().width ?? 0,
      previewPosition: rightColumn
        ? getComputedStyle(rightColumn).position
        : null,
      previewTop: rightColumn ? getComputedStyle(rightColumn).top : null,
      dotBackground: stage ? getComputedStyle(stage).backgroundImage : null,
      dotSize: stage ? getComputedStyle(stage).backgroundSize : null,
    };
  });

  expect(layout.editDisplay).toBe("block");
  expect(layout.previewDisplay).toBe("block");
  expect(layout.leftWidth).toBeGreaterThan(438);
  expect(layout.leftWidth).toBeLessThan(442);
  expect(layout.previewPosition).toBe("sticky");
  expect(layout.previewTop).toBe("80px");
  expect(layout.dotBackground).toContain("radial-gradient");
  expect(layout.dotSize).toBe("16px 16px");
});

test("switches edit and preview tabs on mobile without remounting", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const tabList = page.getByRole("tablist", { name: "Workspace view" });
  await expect(tabList).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Primary Contact" }),
  ).toBeVisible();
  await expect(page.getByText("Live card preview")).toBeHidden();

  await page.evaluate(() => {
    const headings = Array.from(
      document.querySelectorAll<HTMLElement>('#main-content [role="tabpanel"]'),
    );
    headings.forEach((panel) => panel.setAttribute("data-probe", "kept"));
  });

  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByText("Live card preview")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Primary Contact" }),
  ).toBeHidden();
  await expect(page.locator('[data-probe="kept"]')).toHaveCount(2);
  const tabListBox = await tabList.boundingBox();
  const stageBox = await page.locator("main .bg-dot-grid").boundingBox();
  expect(tabListBox).not.toBeNull();
  expect(stageBox).not.toBeNull();
  expect(stageBox!.y - (tabListBox!.y + tabListBox!.height)).toBeLessThan(64);

  await page.getByRole("tab", { name: "Edit" }).click();
  await expect(
    page.getByRole("heading", { name: "Primary Contact" }),
  ).toBeVisible();
  await expect(page.getByText("Live card preview")).toBeHidden();
});

test("generates, persists, and exports decodable 300 DPI PNGs for vCard 3.0 and 4.0", async ({
  page,
}) => {
  const health = collectPageHealth(page);
  await page.goto("/");
  await expect(page.getByText("Saved locally")).toBeVisible();

  await fillContactFields(page);
  await expect(page.getByText("Saved locally")).toBeVisible();
  await expect(
    page.getByRole("img", { name: "QR code preview" }).locator("canvas"),
  ).toBeVisible();

  const png30 = await downloadPng(page);
  expect(png30.filename).toBe("ada-lovelace-visiting-card.png");
  const decoded30 = await decodePngQr(page, png30.base64);
  expect(decoded30.width).toBe(1050);
  expect(decoded30.height).toBe(600);
  expect(decoded30.data).toBe(VCARD_30);

  await page.getByRole("radio", { name: "vCard 4.0" }).click();
  await expect(page.getByText("Saved locally")).toBeVisible();

  const png40 = await downloadPng(page);
  expect(png40.filename).toBe("ada-lovelace-visiting-card.png");
  const decoded40 = await decodePngQr(page, png40.base64);
  expect(decoded40.width).toBe(1050);
  expect(decoded40.height).toBe(600);
  expect(decoded40.data).toBe(VCARD_40);

  await page.reload();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await expect(page.getByLabel(/Full name/)).toHaveValue("Ada Lovelace");
  await expect(page.getByLabel(/Phone/)).toHaveValue("+1 (555) 123-4567");
  await expect(page.getByLabel(/Note/)).toHaveValue("First programmer");
  await expect(page.getByRole("radio", { name: "vCard 4.0" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(
    page.getByRole("img", { name: "QR code preview" }).locator("canvas"),
  ).toBeVisible();

  const origin = new URL(page.url()).origin;
  expect(
    health.requestedUrls.filter((url) => {
      const parsed = new URL(url);
      return parsed.protocol.startsWith("http") && parsed.origin !== origin;
    }),
  ).toEqual([]);
  expect(health.badResponses).toEqual([]);
  expect(health.browserErrors).toEqual([]);
});

test("round trips Unicode contact details through a decoded PNG QR payload", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Saved locally")).toBeVisible();

  await page.getByLabel(/Full name/).fill("Zoë 李");
  await page.getByLabel(/Phone/).fill("+1 555 010 2000");
  await page.getByLabel(/Note/).fill("Café 🚀");
  await expect(page.getByText("Saved locally")).toBeVisible();
  await expect(
    page.getByRole("img", { name: "QR code preview" }).locator("canvas"),
  ).toBeVisible();

  const png = await downloadPng(page);
  const decoded = await decodePngQr(page, png.base64);
  expect(decoded.width).toBe(1050);
  expect(decoded.height).toBe(600);
  expect(decoded.data).toBe(
    [
      "BEGIN:VCARD",
      "VERSION:3.0",
      "N:李;Zoë;;;",
      "FN:Zoë 李",
      "TEL;TYPE=CELL:+1 555 010 2000",
      "NOTE:Café 🚀",
      "END:VCARD",
    ].join("\r\n"),
  );
});

test("switches from mobile Preview back to Edit and focuses the first invalid field on export", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByText("Saved locally")).toBeVisible();

  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByRole("tab", { name: "Preview" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.getByRole("button", { name: "Download PNG" }).click();

  await expect(page.getByRole("tab", { name: "Edit" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByLabel(/Full name/)).toBeFocused();
  await expect(page.getByText("Name is required.")).toBeVisible();
  await expect(page.getByText("Live card preview")).toBeHidden();
});

test("cancels and confirms the Reset AlertDialog", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.getByLabel(/Full name/).fill("Ada Lovelace");
  await page.getByLabel(/Phone/).fill("+1 555 010 2000");
  await expect(page.getByText("Saved locally")).toBeVisible();

  await page.getByRole("button", { name: "Reset" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Reset this card?");
  await expect(dialog).toContainText(
    "This clears all contact details and restores the default settings for this card.",
  );
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel(/Full name/)).toHaveValue("Ada Lovelace");
  await expect(page.getByLabel(/Phone/)).toHaveValue("+1 555 010 2000");

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(dialog).toBeVisible();
  await page.getByRole("button", { name: "Reset card" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel(/Full name/)).toHaveValue("");
  await expect(page.getByLabel(/Phone/)).toHaveValue("");
  await expect(
    page.getByText(
      "Enter your name and phone number to generate your QR card.",
    ),
  ).toBeVisible();
  await expect(page.getByText("Saved locally")).toBeVisible();

  await page.reload();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await expect(page.getByLabel(/Full name/)).toHaveValue("");
  await expect(page.getByLabel(/Phone/)).toHaveValue("");
});

test("shows the cross-tab banner with working Keep editing and Reload latest actions", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.getByText("Saved locally")).toBeVisible();
  const secondPage = await context.newPage();
  try {
    await secondPage.goto("/");
    await expect(secondPage.getByText("Saved locally")).toBeVisible();

    await page.getByLabel(/Full name/).fill("Ada Lovelace");
    await page.getByLabel(/Phone/).fill("+1 555 010 2000");
    await expect(page.getByText("Saved locally")).toBeVisible();

    const banner = secondPage.getByText("This card changed in another tab");
    await expect(banner).toBeVisible();
    await secondPage.getByRole("button", { name: "Keep editing" }).click();
    await expect(banner).toBeHidden();
    await expect(secondPage.getByLabel(/Full name/)).toHaveValue("");

    await page.getByLabel(/Full name/).fill("Grace Hopper");
    await expect(page.getByText("Saved locally")).toBeVisible();

    await expect(banner).toBeVisible();
    await secondPage.getByRole("button", { name: "Reload latest" }).click();
    await expect(banner).toBeHidden();
    await expect(secondPage.getByLabel(/Full name/)).toHaveValue(
      "Grace Hopper",
    );
  } finally {
    await secondPage.close();
  }
});

test("supports keyboard operation for vCard selection, Reset, and invalid export focus", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByText("Saved locally")).toBeVisible();

  await page.getByRole("radio", { name: "vCard 3.0" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "vCard 4.0" })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  const reset = page.getByRole("button", { name: "Reset" });
  await reset.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(reset).toBeFocused();

  await page.getByRole("button", { name: "Download PNG" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel(/Full name/)).toBeFocused();
  await expect(page.getByText("Name is required.")).toBeVisible();
});

test("supports keyboard focus, skip link, and theme menu", async ({ page }) => {
  await page.goto("/");

  await page.keyboard.press("Tab");
  const skipLink = page.locator('a[href="#main-content"]');
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeVisible();
  const skipOutline = await skipLink.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      color: style.outlineColor,
    };
  });
  expect(skipOutline.style).toBe("solid");
  expect(skipOutline.width).toBe("2px");
  expect(skipOutline.color).not.toBe("rgba(0, 0, 0, 0)");

  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();

  await page.goto("/");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const themeButton = page.getByRole("button", { name: "Color theme" });
  await expect(themeButton).toBeFocused();
  const buttonOutline = await themeButton.evaluate(
    (element) => getComputedStyle(element).outlineStyle,
  );
  expect(buttonOutline).toBe("solid");

  await page.keyboard.press("Enter");
  const systemItem = page.getByRole("menuitemradio", { name: "System" });
  await expect(systemItem).toBeVisible();
  await expect(systemItem).toBeFocused();
  const menuItemOutline = await systemItem.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      color: style.outlineColor,
    };
  });
  expect(menuItemOutline.style).toBe("solid");
  expect(menuItemOutline.width).toBe("2px");
  expect(menuItemOutline.color).not.toBe("rgba(0, 0, 0, 0)");
  await page.keyboard.press("Escape");
  await expect(themeButton).toBeFocused();
});

test("disables motion under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const durations = await page.evaluate(() => {
    const button = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Color theme"]',
    );
    if (!button) {
      return null;
    }
    const style = getComputedStyle(button);
    return {
      transition: style.transitionDuration,
      scroll: getComputedStyle(document.documentElement).scrollBehavior,
    };
  });
  expect(durations).not.toBeNull();
  const transitionSeconds = parseFloat(durations?.transition ?? "1");
  expect(transitionSeconds).toBeLessThanOrEqual(0.00001);
  expect(durations?.scroll).toBe("auto");

  await page.emulateMedia({ reducedMotion: "no-preference" });
  const normalDuration = await page
    .getByRole("button", { name: "Color theme" })
    .evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(parseFloat(normalDuration)).toBeCloseTo(0.12, 3);
});

test("renders the 404 page with shared chrome", async ({ page }) => {
  const health = collectPageHealth(page);
  const response = await page.goto("/does-not-exist/");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { level: 1, name: "Page not found" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(
    page.getByText("The page you are looking for does not exist."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Color theme" })).toBeVisible();

  const documentNotFoundError =
    "Failed to load resource: the server responded with a status of 404 (Not Found)";
  expect(health.browserErrors).toEqual([documentNotFoundError]);
  expect(health.badResponses).toHaveLength(1);
  expect(health.badResponses[0]).toMatch(/^404 .*\/does-not-exist\/$/);

  await page.getByRole("link", { name: "Go to the home page" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "QR Visiting Card" }),
  ).toBeVisible();

  expect(health.browserErrors).toEqual([documentNotFoundError]);
  expect(health.badResponses).toHaveLength(1);
  expect(health.badResponses[0]).toMatch(/^404 .*\/does-not-exist\/$/);
});

test("returns 400 for malformed percent escapes and keeps serving", async ({
  request,
}) => {
  const malformed = await request.get("/%E0%A4%A");
  expect(malformed.status()).toBe(400);
  const home = await request.get("/");
  expect(home.status()).toBe(200);
});
