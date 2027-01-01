import { MAX_BACKUP_BYTES } from "@/lib/schema";
import { err, ok, type Result } from "@/lib/result";

export type JsonError = "file_too_large" | "invalid_json" | "unsafe_json_key";

const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function containsUnsafeOwnKey(value: unknown): boolean {
  const stack: unknown[] = [value];

  while (stack.length > 0) {
    const current = stack.pop();
    if (current === null || typeof current !== "object") {
      continue;
    }

    if (Array.isArray(current)) {
      for (const item of current) {
        if (item !== null && typeof item === "object") {
          stack.push(item);
        }
      }
      continue;
    }

    for (const key of Object.keys(current as Record<string, unknown>)) {
      if (UNSAFE_KEYS.has(key)) {
        return true;
      }
      const child = (current as Record<string, unknown>)[key];
      if (child !== null && typeof child === "object") {
        stack.push(child);
      }
    }
  }

  return false;
}

export function safeJsonParse(
  text: string,
  maxBytes: number = MAX_BACKUP_BYTES,
): Result<unknown, JsonError> {
  if (typeof text !== "string") {
    return err("invalid_json", "The file could not be read as JSON.");
  }

  const byteLength = new TextEncoder().encode(text).length;
  if (byteLength > maxBytes) {
    return err("file_too_large", "The file is larger than the allowed limit.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return err("invalid_json", "The file is not valid JSON.");
  }

  if (containsUnsafeOwnKey(parsed)) {
    return err("unsafe_json_key", "The JSON contains an unsafe key.");
  }

  return ok(parsed);
}
