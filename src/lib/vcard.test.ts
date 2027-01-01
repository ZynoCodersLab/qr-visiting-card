import { describe, expect, it } from "vitest";
import { createDefaultCard, validateCardForExport } from "@/lib/schema";
import {
  buildVCard,
  escapeVCardText,
  formatTelUri,
  splitFullName,
} from "@/lib/vcard";

function makeCard(overrides: Record<string, unknown> = {}) {
  const card = createDefaultCard({
    id: "11111111-1111-4111-8111-111111111111",
    now: "2027-01-01T00:00:00.000Z",
  });
  const result = validateCardForExport({
    ...card,
    fullName: "Ada Lovelace",
    phone: "+1 555 123 4567",
    organization: "Analytical Engines",
    jobTitle: "Mathematician",
    email: "ada@example.com",
    website: "https://example.com/ada",
    address: "12 St James Square, London",
    note: "First programmer",
    ...overrides,
  } as typeof card);
  if (!result.ok) {
    throw new Error("Test card must be export ready");
  }
  return result.data;
}

describe("escapeVCardText", () => {
  it("strips disallowed control characters while preserving tabs, CR, and LF", () => {
    expect(
      escapeVCardText("A\u0000B\u0008C\u000BD\u000CE\u001FF\u007F\tG"),
    ).toBe("ABCDEF\tG");
  });

  it("normalizes line endings and escapes backslash first, then commas, semicolons, and newlines", () => {
    expect(escapeVCardText("a\\b,c;d\r\ne\rf\ng")).toBe(
      "a\\\\b\\,c\\;d\\ne\\nf\\ng",
    );
  });

  it("keeps Unicode characters", () => {
    expect(escapeVCardText("José Müller \u4f60\u597d")).toBe(
      "José Müller \u4f60\u597d",
    );
  });
});

describe("splitFullName", () => {
  it("puts a single word name in first with an empty last name", () => {
    expect(splitFullName("Prince")).toEqual({ first: "Prince", last: "" });
  });

  it("splits on the last whitespace run after trimming", () => {
    expect(splitFullName("  Ada   Byron   Lovelace  ")).toEqual({
      first: "Ada   Byron",
      last: "Lovelace",
    });
  });

  it("handles an empty name", () => {
    expect(splitFullName("   ")).toEqual({ first: "", last: "" });
  });
});

describe("formatTelUri", () => {
  it("removes whitespace and parentheses for RFC 3966 tel URIs", () => {
    expect(formatTelUri("+1 (555) 123-4567")).toBe("+1555123-4567");
  });
});

describe("buildVCard", () => {
  it("builds canonical vCard 3.0 with CRLF and no trailing CRLF", () => {
    const payload = buildVCard(makeCard());
    expect(payload).toBe(
      [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "N:Lovelace;Ada;;;",
        "FN:Ada Lovelace",
        "TEL;TYPE=CELL:+1 555 123 4567",
        "ORG:Analytical Engines",
        "TITLE:Mathematician",
        "EMAIL:ada@example.com",
        "URL:https://example.com/ada",
        "ADR:;;12 St James Square\\, London;;;;",
        "NOTE:First programmer",
        "END:VCARD",
      ].join("\r\n"),
    );
    expect(payload.endsWith("\r\n")).toBe(false);
  });

  it("builds vCard 4.0 with an RFC 3966 tel URI and canonical ordering", () => {
    const payload = buildVCard(
      makeCard({
        vcardVersion: "4.0",
        fullName: "Prince",
        phone: "+1 (555) 123-4567",
      }),
    );
    const lines = payload.split("\r\n");
    expect(lines[0]).toBe("BEGIN:VCARD");
    expect(lines[1]).toBe("VERSION:4.0");
    expect(lines[2]).toBe("N:;Prince;;;");
    expect(lines[3]).toBe("FN:Prince");
    expect(lines[4]).toBe("TEL;TYPE=cell;VALUE=uri:tel:+1555123-4567");
    expect(lines[lines.length - 1]).toBe("END:VCARD");
  });

  it("escapes injected text and leaves URL punctuation alone", () => {
    const payload = buildVCard(
      makeCard({
        address: "Line 1\\path, Suite; 2\r\nBEGIN:VCARD",
        note: "a,b;c\\d\r\nEND:VCARD",
        website: "example.com/a;b,c",
      }),
    );

    expect(payload).toContain("URL:https://example.com/a;b,c");
    expect(payload).toContain(
      "ADR:;;Line 1\\\\path\\, Suite\\; 2\\nBEGIN:VCARD;;;;",
    );
    expect(payload).toContain("NOTE:a\\,b\\;c\\\\d\\nEND:VCARD");
    expect(
      payload.split("\r\n").filter((line) => line === "BEGIN:VCARD"),
    ).toHaveLength(1);
    expect(
      payload.split("\r\n").filter((line) => line === "END:VCARD"),
    ).toHaveLength(1);
  });

  it("omits empty optional lines and invalid website values", () => {
    const payload = buildVCard({
      ...makeCard({
        organization: "  ",
        jobTitle: "",
        email: "",
        website: "",
        address: "",
        note: "",
      }),
      website: "not a valid url with spaces",
    });
    expect(payload).toBe(
      [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "N:Lovelace;Ada;;;",
        "FN:Ada Lovelace",
        "TEL;TYPE=CELL:+1 555 123 4567",
        "END:VCARD",
      ].join("\r\n"),
    );
  });
});
