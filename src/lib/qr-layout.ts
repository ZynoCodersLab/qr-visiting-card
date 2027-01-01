import qrcode from "qrcode-generator";
import { deriveErrorCorrection } from "@/lib/schema";
import { err, ok, type Result } from "@/lib/result";

export const US_TRIM_MM = { width: 88.9, height: 50.8 } as const;
export const US_TRIM_PX_300DPI = { width: 1050, height: 600 } as const;
export const QR_HEIGHT_RATIO = 0.84;
export const QR_DENSITY_WARNING_MIN_VERSION = 15;
export const SLICE_ONE_QUIET_ZONE_MODULES = 4;

export const EMPTY_PAYLOAD_MESSAGE =
  "Enter required contact details to generate a QR code.";
export const QR_CAPACITY_MESSAGE =
  "Contact details exceed QR code capacity. Shorten optional fields or links.";

export interface QrLayout {
  version: number;
  moduleCount: number;
  errorCorrectionLevel: "M" | "H";
  utf8ByteLength: number;
  densityWarning: boolean;
  trimWidthPx: number;
  trimHeightPx: number;
  qrBoxPx: number;
  marginPx: number;
  qrOriginX: number;
  qrOriginY: number;
}

export interface ComputeQrLayoutOptions {
  logoId?: string | null;
  cardSize?: "us";
}

const utf8Encoder = new TextEncoder();

qrcode.stringToBytesFuncs["UTF-8"] = (value: string) =>
  Array.from(utf8Encoder.encode(value));
qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];

export function computeQrLayout(
  payload: string,
  options: ComputeQrLayoutOptions = {},
): Result<QrLayout, "qr_capacity_exceeded" | "empty_payload"> {
  if (payload.length === 0) {
    return err("empty_payload", EMPTY_PAYLOAD_MESSAGE);
  }

  const errorCorrectionLevel = deriveErrorCorrection({
    logoId: options.logoId ?? null,
  });
  const qr = qrcode(0, errorCorrectionLevel);
  qr.addData(payload, "Byte");

  try {
    qr.make();
  } catch {
    return err("qr_capacity_exceeded", QR_CAPACITY_MESSAGE);
  }

  const moduleCount = qr.getModuleCount();
  const version = (moduleCount - 17) / 4;
  const utf8ByteLength = utf8Encoder.encode(payload).length;
  const trimWidthPx = US_TRIM_PX_300DPI.width;
  const trimHeightPx = US_TRIM_PX_300DPI.height;
  const qrBoxPx = Math.round(trimHeightPx * QR_HEIGHT_RATIO);
  const totalModules = moduleCount + 2 * SLICE_ONE_QUIET_ZONE_MODULES;
  const marginPx = Math.ceil(
    (qrBoxPx / totalModules) * SLICE_ONE_QUIET_ZONE_MODULES,
  );
  const qrOriginX = Math.floor((trimWidthPx - qrBoxPx) / 2);
  const qrOriginY = Math.floor((trimHeightPx - qrBoxPx) / 2);

  return ok({
    version,
    moduleCount,
    errorCorrectionLevel,
    utf8ByteLength,
    densityWarning: version >= QR_DENSITY_WARNING_MIN_VERSION,
    trimWidthPx,
    trimHeightPx,
    qrBoxPx,
    marginPx,
    qrOriginX,
    qrOriginY,
  });
}
