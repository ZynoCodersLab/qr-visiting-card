import {
  MAX_LOGO_DATA_URL_LENGTH,
  MAX_LOGO_OUTPUT_DIMENSION,
  MAX_LOGO_STORED_BYTES,
} from "@/lib/schema";
import { err, ok, type Result } from "@/lib/result";

export type PngError =
  | "invalid_data_url"
  | "invalid_png_signature"
  | "invalid_png_ihdr"
  | "logo_too_large"
  | "logo_dimensions_exceeded";

const PNG_DATA_URL_PREFIX = "data:image/png;base64,";
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

const BASE64_LOOKUP = (() => {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const table = new Int16Array(128).fill(-1);
  for (let index = 0; index < alphabet.length; index += 1) {
    table[alphabet.charCodeAt(index)] = index;
  }
  return table;
})();

function decodeBase64(base64: string): Uint8Array {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const outputLength = (base64.length / 4) * 3 - padding;
  const bytes = new Uint8Array(outputLength);
  let outputIndex = 0;

  for (let index = 0; index < base64.length; index += 4) {
    const a = BASE64_LOOKUP[base64.charCodeAt(index)] ?? -1;
    const b = BASE64_LOOKUP[base64.charCodeAt(index + 1)] ?? -1;
    const c =
      base64[index + 2] === "="
        ? 0
        : (BASE64_LOOKUP[base64.charCodeAt(index + 2)] ?? -1);
    const d =
      base64[index + 3] === "="
        ? 0
        : (BASE64_LOOKUP[base64.charCodeAt(index + 3)] ?? -1);

    const combined = (a << 18) | (b << 12) | (c << 6) | d;
    bytes[outputIndex++] = (combined >> 16) & 0xff;
    if (outputIndex < outputLength) {
      bytes[outputIndex++] = (combined >> 8) & 0xff;
    }
    if (outputIndex < outputLength) {
      bytes[outputIndex++] = combined & 0xff;
    }
  }

  return bytes;
}

export interface PngInfo {
  width: number;
  height: number;
  byteSize: number;
}

export function inspectPngDataUrl(dataUrl: string): Result<PngInfo, PngError> {
  if (typeof dataUrl !== "string") {
    return err("invalid_data_url", "The logo must be a PNG data URL.");
  }

  if (dataUrl.length > MAX_LOGO_DATA_URL_LENGTH) {
    return err("logo_too_large", "The logo is larger than the allowed limit.");
  }

  if (!dataUrl.startsWith(PNG_DATA_URL_PREFIX)) {
    return err("invalid_data_url", "The logo must be a PNG data URL.");
  }

  const base64 = dataUrl.slice(PNG_DATA_URL_PREFIX.length);
  if (
    base64.length === 0 ||
    base64.length % 4 !== 0 ||
    !BASE64_PATTERN.test(base64)
  ) {
    return err("invalid_data_url", "The logo data is not valid base64.");
  }

  let bytes: Uint8Array;
  try {
    bytes = decodeBase64(base64);
  } catch {
    return err("invalid_data_url", "The logo data is not valid base64.");
  }

  if (bytes.length < 8) {
    return err("invalid_png_signature", "The logo is not a valid PNG.");
  }

  for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
    if (bytes[index] !== PNG_SIGNATURE[index]) {
      return err("invalid_png_signature", "The logo is not a valid PNG.");
    }
  }

  if (bytes.length < 33) {
    return err("invalid_png_ihdr", "The PNG header is incomplete.");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ihdrLength = view.getUint32(8, false);
  if (ihdrLength !== 13) {
    return err("invalid_png_ihdr", "The PNG header is invalid.");
  }

  if (
    bytes[12] !== 0x49 ||
    bytes[13] !== 0x48 ||
    bytes[14] !== 0x44 ||
    bytes[15] !== 0x52
  ) {
    return err("invalid_png_ihdr", "The PNG header is invalid.");
  }

  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (
    width < 1 ||
    height < 1 ||
    width > MAX_LOGO_OUTPUT_DIMENSION ||
    height > MAX_LOGO_OUTPUT_DIMENSION
  ) {
    return err(
      "logo_dimensions_exceeded",
      "The logo dimensions are outside the allowed range.",
    );
  }

  const byteSize = bytes.length;
  if (byteSize > MAX_LOGO_STORED_BYTES) {
    return err("logo_too_large", "The logo is larger than the allowed limit.");
  }

  return ok({ width, height, byteSize });
}
