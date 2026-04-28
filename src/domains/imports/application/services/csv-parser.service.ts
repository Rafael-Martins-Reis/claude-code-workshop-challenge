import "server-only";

import { ImportInvalidCsvError } from "@/domains/imports/domain/import-errors";
import type { RawRow } from "@/domains/imports/domain/import-draft.types";

/**
 * Parser RFC4180 determinístico — sem dependência externa.
 * Suporta aspas duplas, campos com quebra de linha e vírgula como separador.
 */
function parseRfc4180(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          // escaped quote
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      i++;
      continue;
    }

    if (ch === ",") {
      row.push(field);
      field = "";
      i++;
      continue;
    }

    if (ch === "\r" && input[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 2;
      continue;
    }

    if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
      continue;
    }

    field += ch;
    i++;
  }

  // última linha sem newline final
  if (row.length > 0 || field !== "") {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

export type ParseCsvResult = {
  headers: string[];
  rows: RawRow[];
};

/**
 * Parseia um CSV (string ou Buffer UTF-8) e retorna headers + rows.
 * Lança ImportInvalidCsvError se o arquivo não tiver header ou nenhuma linha.
 */
export function parseCsv(input: string | Buffer): ParseCsvResult {
  const text = typeof input === "string" ? input : input.toString("utf-8");
  const trimmed = text.trim();

  if (!trimmed) {
    throw new ImportInvalidCsvError("Arquivo CSV está vazio.");
  }

  const raw = parseRfc4180(trimmed);

  if (raw.length === 0 || !raw[0] || raw[0].length === 0) {
    throw new ImportInvalidCsvError("CSV não possui cabeçalho.");
  }

  const headers = raw[0].map((h) => h.trim());

  if (headers.every((h) => h === "")) {
    throw new ImportInvalidCsvError("Linha de cabeçalho está vazia.");
  }

  const dataRows = raw.slice(1).filter((r) => r.some((c) => c.trim() !== ""));

  const rows: RawRow[] = dataRows.map((cells) => {
    const row: RawRow = {};
    headers.forEach((header, idx) => {
      row[header] = (cells[idx] ?? "").trim();
    });
    return row;
  });

  return { headers, rows };
}
