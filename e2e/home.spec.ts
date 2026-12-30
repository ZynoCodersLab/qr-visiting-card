import { expect, test } from "@playwright/test";

test("home page renders with no external requests", async ({ page }) => {
  const requestedUrls: string[] = [];
  const browserErrors: string[] = [];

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

  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "QR Visiting Card" }),
  ).toBeVisible();

  const origin = new URL(page.url()).origin;
  const externalUrls = requestedUrls.filter((url) => {
    const parsed = new URL(url);
    return parsed.protocol.startsWith("http") && parsed.origin !== origin;
  });

  expect(externalUrls).toEqual([]);
  expect(browserErrors).toEqual([]);
});
