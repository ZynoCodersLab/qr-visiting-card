export interface CryptoSource {
  randomUUID?: () => string;
  getRandomValues?: (array: Uint8Array) => Uint8Array;
}

function formatUuidV4(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10, 16).join(""),
  ].join("-");
}

export function generateId(cryptoSource?: CryptoSource): string {
  const source =
    cryptoSource ??
    (typeof globalThis !== "undefined"
      ? (globalThis.crypto as CryptoSource | undefined)
      : undefined);

  if (source && typeof source.randomUUID === "function") {
    try {
      const id = source.randomUUID();
      if (typeof id === "string" && id.length > 0) {
        return id;
      }
    } catch {
      // Fall through to the getRandomValues based fallback.
    }
  }

  if (source && typeof source.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    source.getRandomValues(bytes);
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    return formatUuidV4(bytes);
  }

  throw new Error("No secure random source is available.");
}
