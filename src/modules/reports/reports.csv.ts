/**
 * Minimal, dependency-free CSV serialization for report exports.
 *
 * Values are escaped per RFC 4180: fields containing a comma, double-quote, or
 * newline are wrapped in double-quotes with inner quotes doubled. Dates render as
 * ISO-8601 and objects as compact JSON so nested metadata survives a round-trip.
 */

/** A single output column: a header label and how to pull its value from a row. */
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

/** Serialize `rows` into a CSV string using the given column definitions. */
export function toCsv<T>(columns: CsvColumn<T>[], rows: T[]): string {
  const header = columns.map((c) => escapeCell(c.header)).join(",");
  const lines = rows.map((row) => columns.map((c) => escapeCell(c.value(row))).join(","));
  return [header, ...lines].join("\r\n");
}
