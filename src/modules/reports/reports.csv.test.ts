import { describe, it, expect } from "vitest";
import { toCsv, CSV_BOM, type CsvColumn } from "./reports.csv.js";

interface Row {
  name: string;
  note: string | null;
  meta?: unknown;
}

const cols: CsvColumn<Row>[] = [
  { header: "Name", value: (r) => r.name },
  { header: "Note", value: (r) => r.note },
];

describe("toCsv", () => {
  it("escapes commas, quotes, and newlines per RFC 4180", () => {
    const csv = toCsv(cols, [
      { name: "Alice, A", note: 'has "quotes"' },
      { name: "line\nbreak", note: null },
    ]);
    const lines = csv.split("\r\n");

    expect(lines[0]).toBe("Name,Note");
    expect(lines[1]).toBe('"Alice, A","has ""quotes"""');
    // null renders as an empty field; the embedded newline forces quoting.
    expect(csv).toContain('"line\nbreak",');
  });

  it("serializes objects as compact JSON", () => {
    const metaCols: CsvColumn<Row>[] = [{ header: "Meta", value: (r) => r.meta }];
    const csv = toCsv(metaCols, [{ name: "", note: null, meta: { k: 1 } }]);

    expect(csv).toBe('Meta\r\n"{""k"":1}"');
  });

  it("serializes Date values as ISO-8601", () => {
    const date = new Date("2026-07-13T00:00:00.000Z");
    const dateCols: CsvColumn<{ d: Date }>[] = [{ header: "When", value: (r) => r.d }];
    const csv = toCsv(dateCols, [{ d: date }]);

    expect(csv).toBe("When\r\n2026-07-13T00:00:00.000Z");
  });

  it("returns only the header row when there are no data rows", () => {
    const csv = toCsv([{ header: "A", value: () => 1 }], []);
    expect(csv).toBe("A");
  });

  it("CSV_BOM is the UTF-8 byte-order mark", () => {
    expect(CSV_BOM).toBe("﻿");
  });
});
