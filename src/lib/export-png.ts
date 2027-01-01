import { buildPngFilename } from "@/lib/filename";
import {
  US_TRIM_PX_300DPI,
  computeQrLayout,
  type QrLayout,
} from "@/lib/qr-layout";
import { renderQrCanvas } from "@/lib/qr-renderer";
import { buildVCard } from "@/lib/vcard";
import { TEMPLATES, type TemplateDefinition } from "@/lib/templates";
import { validateCardForExport, type CardRecord } from "@/lib/schema";
import { err, ok, type Result } from "@/lib/result";

export const EXPORT_ERROR_MESSAGE = "Could not create the PNG file. Try again.";

export type ExportError =
  | "validation_failed"
  | "empty_payload"
  | "qr_capacity_exceeded"
  | "qr_load_failed"
  | "qr_render_failed"
  | "canvas_unavailable"
  | "blob_failed";

export interface ExportPngData {
  blob: Blob;
  filename: string;
  width: 1050;
  height: 600;
}

export interface PreparedCardExport {
  card: CardRecord;
  payload: string;
  layout: QrLayout;
  template: TemplateDefinition;
}

export function prepareCardExport(
  card: CardRecord,
): Result<PreparedCardExport, ExportError> {
  const validated = validateCardForExport(card);
  if (!validated.ok) {
    return err("validation_failed", validated.error.message, {
      fields: validated.error.fields,
      warnings: validated.warnings,
    });
  }

  const payload = buildVCard(validated.data);
  const layoutResult = computeQrLayout(payload, {
    logoId: null,
    cardSize: "us",
  });
  if (!layoutResult.ok) {
    return err(layoutResult.error.code, layoutResult.error.message, {
      warnings: layoutResult.warnings,
    });
  }

  return ok({
    card: validated.data,
    payload,
    layout: layoutResult.data,
    template: TEMPLATES["minimal-light"],
  });
}

export async function renderPreparedCardPngBlob(
  prepared: PreparedCardExport,
): Promise<Result<ExportPngData, ExportError>> {
  const { card, payload, layout, template } = prepared;
  const rendered = await renderQrCanvas({
    payload,
    layout,
    template,
    pixelScale: 1,
  });
  if (!rendered.ok) {
    return err(rendered.error.code, EXPORT_ERROR_MESSAGE, {
      warnings: rendered.warnings,
    });
  }

  try {
    if (typeof document === "undefined") {
      return err("canvas_unavailable", EXPORT_ERROR_MESSAGE);
    }
    const canvas = document.createElement("canvas");
    canvas.width = US_TRIM_PX_300DPI.width;
    canvas.height = US_TRIM_PX_300DPI.height;
    const context = canvas.getContext("2d");
    if (!context) {
      return err("canvas_unavailable", EXPORT_ERROR_MESSAGE);
    }
    context.fillStyle = template.backgroundColor;
    context.fillRect(0, 0, US_TRIM_PX_300DPI.width, US_TRIM_PX_300DPI.height);
    context.drawImage(
      rendered.data,
      layout.qrOriginX,
      layout.qrOriginY,
      layout.qrBoxPx,
      layout.qrBoxPx,
    );

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), "image/png");
    });
    if (!blob) {
      return err("blob_failed", EXPORT_ERROR_MESSAGE);
    }

    return ok({
      blob,
      filename: buildPngFilename(card.fullName),
      width: 1050,
      height: 600,
    });
  } catch {
    return err("blob_failed", EXPORT_ERROR_MESSAGE);
  }
}

export async function renderCardPngBlob(
  card: CardRecord,
): Promise<Result<ExportPngData, ExportError>> {
  const prepared = prepareCardExport(card);
  if (!prepared.ok) {
    return prepared;
  }
  return renderPreparedCardPngBlob(prepared.data);
}

export function triggerPngDownload(
  blob: Blob,
  filename: string,
  revokeDelayMs = 1000,
): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
  }
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, revokeDelayMs);
}
