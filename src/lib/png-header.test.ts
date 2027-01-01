import { describe, expect, it } from "vitest";
import { inspectPngDataUrl } from "@/lib/png-header";
import { MAX_LOGO_DATA_URL_LENGTH, MAX_LOGO_STORED_BYTES } from "@/lib/schema";

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function pngBytes(
  width: number,
  height: number,
  totalBytes = 33,
  options: { ihdrLength?: number; type?: string } = {},
): Uint8Array {
  const bytes = new Uint8Array(totalBytes);
  bytes.set(SIGNATURE, 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, options.ihdrLength ?? 13, false);
  const type = options.type ?? "IHDR";
  for (let index = 0; index < 4; index += 1) {
    bytes[12 + index] = type.charCodeAt(index);
  }
  if (totalBytes >= 24) {
    view.setUint32(16, width, false);
    view.setUint32(20, height, false);
  }
  return bytes;
}

function toDataUrl(bytes: Uint8Array): string {
  return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`;
}

function pngDataUrl(
  width: number,
  height: number,
  totalBytes = 33,
  options?: { ihdrLength?: number; type?: string },
): string {
  return toDataUrl(pngBytes(width, height, totalBytes, options));
}

describe("inspectPngDataUrl", () => {
  // covers: AC-6, AC-7
  it("reads dimensions and byte size for a minimal PNG header", () => {
    const result = inspectPngDataUrl(pngDataUrl(256, 128, 64));
    expect(result).toEqual({
      ok: true,
      data: { width: 256, height: 128, byteSize: 64 },
      warnings: [],
    });
  });

  // covers: AC-6, AC-7
  it("accepts the 1 and 512 dimension bounds", () => {
    expect(inspectPngDataUrl(pngDataUrl(1, 1)).ok).toBe(true);
    expect(inspectPngDataUrl(pngDataUrl(512, 512)).ok).toBe(true);
  });

  // covers: AC-6, AC-7
  it("rejects a wrong prefix or invalid base64", () => {
    const cases = [
      "https://example.com/logo.png",
      "data:image/jpeg;base64,AAAA",
      "data:image/png;base64,",
      "data:image/png;base64,AAA",
      "data:image/png;base64,!!!!",
    ];
    for (const dataUrl of cases) {
      const result = inspectPngDataUrl(dataUrl);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("invalid_data_url");
      }
    }
  });

  // covers: AC-6, AC-7
  it("rejects a bad PNG signature", () => {
    const bytes = pngBytes(32, 32);
    bytes[0] = 0;
    const result = inspectPngDataUrl(toDataUrl(bytes));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("invalid_png_signature");
    }
  });

  // covers: AC-6, AC-7
  it("rejects missing signature and incomplete header bytes", () => {
    const shortSignature = inspectPngDataUrl(
      toDataUrl(new Uint8Array([0x89, 0x50])),
    );
    expect(!shortSignature.ok && shortSignature.error.code).toBe(
      "invalid_png_signature",
    );

    const shortHeader = inspectPngDataUrl(toDataUrl(pngBytes(32, 32, 24)));
    expect(!shortHeader.ok && shortHeader.error.code).toBe("invalid_png_ihdr");
  });

  // covers: AC-6, AC-7
  it("rejects a wrong IHDR length or type", () => {
    const wrongLength = inspectPngDataUrl(
      pngDataUrl(32, 32, 33, { ihdrLength: 12 }),
    );
    expect(!wrongLength.ok && wrongLength.error.code).toBe("invalid_png_ihdr");

    const wrongType = inspectPngDataUrl(
      pngDataUrl(32, 32, 33, { type: "IHDX" }),
    );
    expect(!wrongType.ok && wrongType.error.code).toBe("invalid_png_ihdr");
  });

  // covers: AC-6, AC-7
  it("rejects dimensions outside 1..512", () => {
    for (const [width, height] of [
      [0, 32],
      [32, 0],
      [513, 32],
      [32, 513],
    ] as const) {
      const result = inspectPngDataUrl(pngDataUrl(width, height));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.code).toBe("logo_dimensions_exceeded");
      }
    }
  });

  // covers: AC-6, AC-7
  it("rejects data URLs over the length cap before decoding", () => {
    const result = inspectPngDataUrl(
      `data:image/png;base64,${"A".repeat(MAX_LOGO_DATA_URL_LENGTH)}`,
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("logo_too_large");
    }
  });

  // covers: AC-6, AC-7
  it("rejects decoded payloads over 512 KiB even within the data URL cap", () => {
    const bytes = pngBytes(32, 32, MAX_LOGO_STORED_BYTES + 1);
    const dataUrl = toDataUrl(bytes);
    expect(dataUrl.length).toBeLessThanOrEqual(MAX_LOGO_DATA_URL_LENGTH);
    const result = inspectPngDataUrl(dataUrl);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("logo_too_large");
    }
  });
});
