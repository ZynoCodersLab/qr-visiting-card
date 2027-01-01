export type WarningCode =
  | "library-soft-limit"
  | "storage-unavailable"
  | "storage-quota-exceeded"
  | "corrupt-entry-isolated"
  | "future-version-readonly"
  | "missing-logo"
  | "incomplete-card-backup"
  | "backup-exceeds-import-limit"
  | "recovered-orphan-cards";

export interface StorageWarning {
  code: WarningCode;
  message: string;
}

export interface ResultError<E extends string = string> {
  code: E;
  message: string;
  fields?: Record<string, string[]>;
}

export type Result<T, E extends string = string> =
  | { ok: true; data: T; warnings: StorageWarning[] }
  | { ok: false; error: ResultError<E>; warnings: StorageWarning[] };

export function ok<T>(
  data: T,
  warnings: StorageWarning[] = [],
): { ok: true; data: T; warnings: StorageWarning[] } {
  return { ok: true, data, warnings };
}

export function err<E extends string>(
  code: E,
  message: string,
  options: {
    warnings?: StorageWarning[];
    fields?: Record<string, string[]>;
  } = {},
): { ok: false; error: ResultError<E>; warnings: StorageWarning[] } {
  const error: ResultError<E> = { code, message };
  if (options.fields) {
    error.fields = options.fields;
  }
  return { ok: false, error, warnings: options.warnings ?? [] };
}

export function warning(code: WarningCode, message: string): StorageWarning {
  return { code, message };
}
