/**
 * Lightweight RFC-4180 CSV parser for OULAD student datasets.
 * Handles UTF-8 BOM, CRLF/LF line endings, quoted fields, and escaped quotes ("").
 */

export interface ParsedCsvResult {
  headers: string[];
  rows: Array<Record<string, string>>;
}

function splitCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  values.push(current.trim());
  return values;
}

export function parseCsvText(rawText: string): ParsedCsvResult {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const lines = cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = splitCsvLine(lines[0]);
  const rows: Array<Record<string, string>> = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i]);
    const record: Record<string, string> = {};
    for (let colIdx = 0; colIdx < headers.length; colIdx += 1) {
      const key = headers[colIdx];
      if (!key) continue;
      record[key] = cells[colIdx] ?? '';
    }
    rows.push(record);
  }

  return { headers, rows };
}
