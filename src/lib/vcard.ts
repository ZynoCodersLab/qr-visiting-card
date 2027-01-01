import type { ExportReadyCard } from "@/lib/schema";
import { normalizeWebsiteUrl } from "@/lib/schema";

const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function escapeVCardText(value: string): string {
  return value
    .replace(CONTROL_CHARACTERS, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

export function splitFullName(fullName: string): {
  first: string;
  last: string;
} {
  const trimmed = fullName.trim();
  if (trimmed === "") {
    return { first: "", last: "" };
  }

  const matches = [...trimmed.matchAll(/\s+/g)];
  const lastMatch = matches[matches.length - 1];
  if (!lastMatch || lastMatch.index === undefined) {
    return { first: trimmed, last: "" };
  }

  return {
    first: trimmed.slice(0, lastMatch.index).trim(),
    last: trimmed.slice(lastMatch.index + lastMatch[0].length).trim(),
  };
}

export function formatTelUri(phone: string): string {
  return phone.replace(/\s+/g, "").replace(/[()]/g, "");
}

export function buildVCard(card: ExportReadyCard): string {
  const lines = ["BEGIN:VCARD", `VERSION:${card.vcardVersion}`];

  const { first, last } = splitFullName(card.fullName);
  lines.push(
    `N:${escapeVCardText(last)};${escapeVCardText(first)};;;`,
    `FN:${escapeVCardText(card.fullName.trim())}`,
  );

  const phone = card.phone.trim();
  if (card.vcardVersion === "4.0") {
    lines.push(`TEL;TYPE=cell;VALUE=uri:tel:${formatTelUri(phone)}`);
  } else {
    lines.push(`TEL;TYPE=CELL:${escapeVCardText(phone)}`);
  }

  const organization = card.organization.trim();
  if (organization !== "") {
    lines.push(`ORG:${escapeVCardText(organization)}`);
  }

  const jobTitle = card.jobTitle.trim();
  if (jobTitle !== "") {
    lines.push(`TITLE:${escapeVCardText(jobTitle)}`);
  }

  const email = card.email.trim();
  if (email !== "") {
    lines.push(`EMAIL:${escapeVCardText(email)}`);
  }

  const website = normalizeWebsiteUrl(card.website);
  if (website.ok && website.data !== "") {
    lines.push(`URL:${website.data}`);
  }

  const address = card.address.trim();
  if (address !== "") {
    lines.push(`ADR:;;${escapeVCardText(address)};;;;`);
  }

  const note = card.note.trim();
  if (note !== "") {
    lines.push(`NOTE:${escapeVCardText(note)}`);
  }

  lines.push("END:VCARD");
  return lines.join("\r\n");
}
