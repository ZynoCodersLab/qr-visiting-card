import { err, ok, type Result } from "@/lib/result";
import type { QrLayout } from "@/lib/qr-layout";
import { TEMPLATES, type TemplateDefinition } from "@/lib/templates";

export const QR_RENDER_ERROR_MESSAGE =
  "Could not render the QR preview. Try again.";

export type QrRendererError = "qr_load_failed" | "qr_render_failed";

export interface BuildQrOptionsArgs {
  payload: string;
  layout: QrLayout;
  template?: TemplateDefinition;
}

export interface RenderQrCanvasArgs extends BuildQrOptionsArgs {
  pixelScale?: number;
}

export interface QrRendererOptions {
  type: "canvas";
  width: number;
  height: number;
  margin: number;
  data: string;
  qrOptions: {
    typeNumber: number;
    mode: "Byte";
    errorCorrectionLevel: "L" | "M" | "Q" | "H";
  };
  dotsOptions: {
    type: TemplateDefinition["qr"]["dotType"];
    color: string;
  };
  cornersSquareOptions: {
    type: TemplateDefinition["qr"]["cornerSquareType"];
    color: string;
  };
  cornersDotOptions: {
    type: TemplateDefinition["qr"]["cornerDotType"];
    color: string;
  };
  backgroundOptions: {
    color: string;
  };
}

// qr-code-styling 1.9.2 inlines its own Latin-1 byte encoder, so raw UTF-8
// text would corrupt diacritics, CJK, and emoji. Pre-encode the payload into a
// binary string so that encoder emits the original UTF-8 bytes. If a library
// upgrade changes how qr-code-styling converts text to bytes, re-check the
// Unicode round trip test in e2e/home.spec.ts.
export function encodeQrData(payload: string): string {
  if (payload.length === 0) {
    return payload;
  }
  const bytes = new TextEncoder().encode(payload);
  let encoded = "";
  for (const byte of bytes) {
    encoded += String.fromCharCode(byte);
  }
  return encoded;
}

export function buildQrOptions({
  payload,
  layout,
  template = TEMPLATES["minimal-light"],
  pixelScale = 1,
}: RenderQrCanvasArgs): QrRendererOptions {
  const scale = Number.isFinite(pixelScale) && pixelScale > 0 ? pixelScale : 1;

  return {
    type: "canvas",
    width: layout.qrBoxPx * scale,
    height: layout.qrBoxPx * scale,
    margin: layout.marginPx * scale,
    data: encodeQrData(payload),
    qrOptions: {
      typeNumber: layout.version,
      mode: "Byte",
      errorCorrectionLevel: layout.errorCorrectionLevel,
    },
    dotsOptions: {
      type: template.qr.dotType,
      color: template.accentColor,
    },
    cornersSquareOptions: {
      type: template.qr.cornerSquareType,
      color: template.accentColor,
    },
    cornersDotOptions: {
      type: template.qr.cornerDotType,
      color: template.accentColor,
    },
    backgroundOptions: {
      color: template.backgroundColor,
    },
  };
}

export async function renderQrCanvas({
  payload,
  layout,
  template = TEMPLATES["minimal-light"],
  pixelScale = 1,
}: RenderQrCanvasArgs): Promise<Result<HTMLCanvasElement, QrRendererError>> {
  let QRCodeStyling: typeof import("qr-code-styling").default;
  try {
    const imported = await import("qr-code-styling");
    QRCodeStyling = imported.default;
  } catch {
    return err("qr_load_failed", QR_RENDER_ERROR_MESSAGE);
  }

  try {
    if (typeof document === "undefined") {
      return err("qr_render_failed", QR_RENDER_ERROR_MESSAGE);
    }
    const options = buildQrOptions({
      payload,
      layout,
      template,
      pixelScale,
    });
    const qr = new QRCodeStyling(
      options as unknown as ConstructorParameters<typeof QRCodeStyling>[0],
    );
    const container = document.createElement("div");
    qr.append(container);
    const raw = await qr.getRawData("png");
    if (!raw) {
      return err("qr_render_failed", QR_RENDER_ERROR_MESSAGE);
    }
    const canvas = container.querySelector("canvas");
    if (!canvas) {
      return err("qr_render_failed", QR_RENDER_ERROR_MESSAGE);
    }
    return ok(canvas);
  } catch {
    return err("qr_render_failed", QR_RENDER_ERROR_MESSAGE);
  }
}
