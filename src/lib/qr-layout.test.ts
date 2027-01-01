import { describe, expect, it } from "vitest";
import {
  QR_DENSITY_WARNING_MIN_VERSION,
  QR_HEIGHT_RATIO,
  SLICE_ONE_QUIET_ZONE_MODULES,
  US_TRIM_MM,
  US_TRIM_PX_300DPI,
  computeQrLayout,
} from "@/lib/qr-layout";

describe("computeQrLayout", () => {
  it("computes UTF-8 byte mode layout for a short payload", () => {
    const result = computeQrLayout(
      "BEGIN:VCARD\r\nFN:Ada Lovelace\r\nEND:VCARD",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const layout = result.data;
    expect(layout.version).toBe((layout.moduleCount - 17) / 4);
    expect(layout.errorCorrectionLevel).toBe("M");
    expect(layout.utf8ByteLength).toBe(
      new TextEncoder().encode("BEGIN:VCARD\r\nFN:Ada Lovelace\r\nEND:VCARD")
        .length,
    );
    expect(layout.densityWarning).toBe(false);
    expect(layout.trimWidthPx).toBe(US_TRIM_PX_300DPI.width);
    expect(layout.trimHeightPx).toBe(US_TRIM_PX_300DPI.height);
    expect(layout.qrBoxPx).toBe(
      Math.round(US_TRIM_PX_300DPI.height * QR_HEIGHT_RATIO),
    );
    expect(layout.qrBoxPx).toBe(504);
    expect(layout.qrOriginX).toBe(273);
    expect(layout.qrOriginY).toBe(48);
    expect(layout.marginPx).toBe(
      Math.ceil(
        (layout.qrBoxPx /
          (layout.moduleCount + 2 * SLICE_ONE_QUIET_ZONE_MODULES)) *
          SLICE_ONE_QUIET_ZONE_MODULES,
      ),
    );
    expect(layout.marginPx).toBeGreaterThanOrEqual(
      (SLICE_ONE_QUIET_ZONE_MODULES * (layout.qrBoxPx - 2 * layout.marginPx)) /
        layout.moduleCount,
    );
    expect(US_TRIM_MM).toEqual({ width: 88.9, height: 50.8 });
  });

  it("measures UTF-8 bytes rather than UTF-16 code units", () => {
    const payload = "José \u4f60\u597d \ud83d\ude80";
    const result = computeQrLayout(payload);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.utf8ByteLength).toBe(
        new TextEncoder().encode(payload).length,
      );
      expect(result.data.utf8ByteLength).toBeGreaterThan(payload.length);
    }
  });

  it("encodes payload bytes as UTF-8 for QR capacity and version sizing", () => {
    const multibyte = computeQrLayout("é".repeat(60));
    const sameByteAscii = computeQrLayout("a".repeat(120));
    expect(multibyte.ok).toBe(true);
    expect(sameByteAscii.ok).toBe(true);
    if (multibyte.ok && sameByteAscii.ok) {
      expect(multibyte.data.version).toBe(sameByteAscii.data.version);
      expect(multibyte.data.moduleCount).toBe(sameByteAscii.data.moduleCount);
    }
  });

  it("uses H error correction when a logo is present", () => {
    const result = computeQrLayout("payload", { logoId: "logo-id" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.errorCorrectionLevel).toBe("H");
    }
  });

  it("returns empty_payload for an empty string", () => {
    const result = computeQrLayout("");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("empty_payload");
    }
  });

  it("returns qr_capacity_exceeded when the payload is too large", () => {
    const result = computeQrLayout("a".repeat(5000));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("qr_capacity_exceeded");
    }
  });

  it("sets a non blocking density warning from version 15 upward", () => {
    const result = computeQrLayout("a".repeat(430));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.version).toBeGreaterThanOrEqual(
        QR_DENSITY_WARNING_MIN_VERSION,
      );
      expect(result.data.densityWarning).toBe(true);
    }
  });

  it("does not warn at version 14 and warns at version 15", () => {
    const version14 = computeQrLayout("a".repeat(362));
    const version15 = computeQrLayout("a".repeat(363));

    expect(version14.ok).toBe(true);
    expect(version15.ok).toBe(true);
    if (version14.ok) {
      expect(version14.data.version).toBe(14);
      expect(version14.data.densityWarning).toBe(false);
    }
    if (version15.ok) {
      expect(version15.data.version).toBe(15);
      expect(version15.data.densityWarning).toBe(true);
    }
  });

  it("keeps at least four modules of quiet zone across dense payloads", () => {
    for (const payload of [
      "short",
      "a".repeat(200),
      "a".repeat(430),
      "a".repeat(900),
    ]) {
      const result = computeQrLayout(payload);
      if (!result.ok) {
        continue;
      }
      const layout = result.data;
      const renderedModulePx =
        (layout.qrBoxPx - 2 * layout.marginPx) / layout.moduleCount;
      expect(layout.marginPx).toBeGreaterThanOrEqual(
        SLICE_ONE_QUIET_ZONE_MODULES * renderedModulePx,
      );
    }
  });
});
