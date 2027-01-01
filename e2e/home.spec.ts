import { expect, test, type Page } from "@playwright/test";

const THEME_KEY = "qr-visiting-card:theme:v1";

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
  await expect(main.getByRole("textbox")).toHaveCount(0);
  await expect(main.getByRole("button")).toHaveCount(0);
  await expect(main.locator("a")).toHaveCount(0);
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
  await expect(page.getByText("Card editor")).toBeVisible();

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
    page.getByRole("heading", { name: "Card editor" }),
  ).toBeVisible();
  await expect(page.getByText("Live card preview")).toBeVisible();

  const layout = await page.evaluate(() => {
    const panels = Array.from(
      document.querySelectorAll<HTMLElement>('#main-content [role="tabpanel"]'),
    );
    const editPanel = panels.find((panel) =>
      panel.textContent?.includes("Card editor"),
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
    page.getByRole("heading", { name: "Card editor" }),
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
  await expect(page.getByRole("heading", { name: "Card editor" })).toBeHidden();
  await expect(page.locator('[data-probe="kept"]')).toHaveCount(2);
  const tabListBox = await tabList.boundingBox();
  const stageBox = await page.locator("main .bg-dot-grid").boundingBox();
  expect(tabListBox).not.toBeNull();
  expect(stageBox).not.toBeNull();
  expect(stageBox!.y - (tabListBox!.y + tabListBox!.height)).toBeLessThan(64);

  await page.getByRole("tab", { name: "Edit" }).click();
  await expect(
    page.getByRole("heading", { name: "Card editor" }),
  ).toBeVisible();
  await expect(page.getByText("Live card preview")).toBeHidden();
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
