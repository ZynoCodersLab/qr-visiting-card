import { expect, test, type Page } from "@playwright/test";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "/qr-card";

function collectPageHealth(page: Page) {
  const requestedUrls: string[] = [];
  const browserErrors: string[] = [];
  const badResponses: string[] = [];
  const responsePaths: string[] = [];
  const fontTypes: string[] = [];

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
  page.on("response", async (response) => {
    const pathname = new URL(response.url()).pathname;
    responsePaths.push(pathname);
    if (response.status() >= 400) {
      badResponses.push(`${response.status()} ${response.url()}`);
    }
    if (pathname.endsWith(".woff2")) {
      const contentType = (await response.allHeaders())["content-type"] ?? "";
      fontTypes.push(contentType);
    }
  });

  return {
    requestedUrls,
    browserErrors,
    badResponses,
    responsePaths,
    fontTypes,
  };
}

test("serves document, fonts, icon, and theme toggle under a base path", async ({
  page,
}) => {
  const health = collectPageHealth(page);
  await page.emulateMedia({ colorScheme: "light" });
  const response = await page.goto(`${BASE_PATH}/`);

  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { level: 1, name: "QR Visiting Card" }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("button", { name: "Color theme" })).toBeVisible();
  await expect(page.getByText("Saved locally")).toBeVisible();
  await page.getByLabel(/Full name/).fill("Ada Lovelace");
  await page.getByLabel(/Phone/).fill("+1 555 010 2000");
  await expect(
    page.getByRole("img", { name: "QR code preview" }).locator("canvas"),
  ).toBeVisible();
  await expect(page.getByText("Saved locally")).toBeVisible();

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
  }));
  expect(fontState).toEqual({
    interLoaded: true,
    monoRegularLoaded: true,
    monoMediumLoaded: true,
  });
  await expect.poll(() => health.fontTypes.length).toBeGreaterThan(0);
  for (const contentType of health.fontTypes) {
    expect(contentType).toContain("font/woff2");
  }
  expect(
    health.responsePaths.some(
      (path) =>
        path.startsWith(`${BASE_PATH}/_next/static/media/`) &&
        path.endsWith(".woff2"),
    ),
  ).toBe(true);
  const iconHref = await page
    .locator('link[rel="icon"]')
    .first()
    .getAttribute("href");
  expect(iconHref).toContain(`${BASE_PATH}/icon.svg`);
  const iconResponse = await page.evaluate(async (href) => {
    const response = await fetch(href, { cache: "no-store" });
    return {
      status: response.status,
      contentType: response.headers.get("content-type"),
    };
  }, iconHref ?? "");
  expect(iconResponse.status).toBe(200);
  expect(iconResponse.contentType).toContain("image/svg+xml");

  await page.getByRole("button", { name: "Color theme" }).click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  const origin = new URL(page.url()).origin;
  const sameOriginPaths = health.requestedUrls
    .map((url) => new URL(url))
    .filter((url) => url.protocol.startsWith("http") && url.origin === origin)
    .map((url) => url.pathname);
  expect(sameOriginPaths.length).toBeGreaterThan(0);
  for (const path of sameOriginPaths) {
    expect(path.startsWith(`${BASE_PATH}/`)).toBe(true);
  }

  expect(health.badResponses).toEqual([]);
  expect(health.browserErrors).toEqual([]);
});
