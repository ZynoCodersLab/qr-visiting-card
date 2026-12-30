function readEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function normalizeBasePath(value: string | undefined): string {
  const trimmed = readEnvValue(value);
  if (!trimmed || trimmed === "/") {
    return "";
  }

  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeadingSlash.replace(/\/+$/, "");
}

export function normalizeSiteUrl(
  value: string | undefined,
): string | undefined {
  const trimmed = readEnvValue(value);
  if (!trimmed) {
    return undefined;
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return undefined;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return undefined;
  }

  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/+$/, "");
}

export const BASE_PATH = normalizeBasePath(process.env.NEXT_PUBLIC_BASE_PATH);

export function withBasePath(path: string): string {
  if (!BASE_PATH) {
    return path;
  }

  if (path === "/") {
    return `${BASE_PATH}/`;
  }

  return path.startsWith("/") ? `${BASE_PATH}${path}` : `${BASE_PATH}/${path}`;
}

export function getSiteUrl(): string | undefined {
  return normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
}

export function getAbsoluteUrl(path: string): string | undefined {
  const siteUrl = getSiteUrl();
  if (!siteUrl) {
    return undefined;
  }

  return `${siteUrl}${withBasePath(path)}`;
}
