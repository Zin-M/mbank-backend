// RFC 4180 CSV: fields with a comma, quote, or newline are wrapped in double-quotes
// (inner quotes doubled). Dates render as ISO-8601, objects as compact JSON.

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => unknown;
}

/** Byte-order mark so Excel opens UTF-8 CSVs with the correct encoding. */
export const CSV_BOM = "﻿";

function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return "";

  let str: string;
  if (value instanceof Date) {
    str = value.toISOString();
  } else if (typeof value === "object") {
    str = JSON.stringify(value);
  } else {
    str = String(value);
  }

  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const header = columns.map((c) => escapeCell(c.header)).join(",");
  const lines = rows.map((row) => columns.map((c) => escapeCell(c.value(row))).join(","));
  return [header, ...lines].join("\r\n");
}
