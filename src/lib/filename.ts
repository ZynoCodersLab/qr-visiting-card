export function buildPngFilename(fullName: string): string {
  const safeName = fullName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");

  return safeName === ""
    ? "visiting-card.png"
    : `${safeName}-visiting-card.png`;
}
