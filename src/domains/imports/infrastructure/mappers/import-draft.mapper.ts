import type { ImportDraft as PrismaImportDraft } from "@prisma/client";

import { ImportDraft } from "@/domains/imports/domain/import-draft.entity";
import { ImportDraftStateError } from "@/domains/imports/domain/import-errors";
import type {
  DraftStatus,
  Mapping,
  RawRow,
} from "@/domains/imports/domain/import-draft.types";

function asRawRows(json: unknown): RawRow[] {
  if (!Array.isArray(json)) {
    throw new ImportDraftStateError(
      "rawRows no banco não é um array — dado corrompido.",
    );
  }
  return json as RawRow[];
}

function asMapping(json: unknown): Mapping {
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new ImportDraftStateError(
      "mapping no banco não é um objeto — dado corrompido.",
    );
  }
  return json as Mapping;
}

function asDraftStatus(status: string): DraftStatus {
  if (status === "PENDING" || status === "COMMITTED" || status === "DISCARDED") {
    return status;
  }
  throw new ImportDraftStateError(`Status desconhecido no banco: "${status}".`);
}

export const ImportDraftMapper = {
  toDomain(row: PrismaImportDraft): ImportDraft {
    return ImportDraft.fromPersistence({
      id: row.id,
      userId: row.userId,
      status: asDraftStatus(row.status),
      rawRows: asRawRows(row.rawRows),
      mapping: asMapping(row.mapping),
      fileName: row.fileName,
      rowCount: row.rowCount,
      expiresAt: row.expiresAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  },

  toPersistence(entity: ImportDraft): {
    id: string;
    userId: string;
    status: "PENDING" | "COMMITTED" | "DISCARDED";
    rawRows: RawRow[];
    mapping: Mapping;
    fileName: string;
    rowCount: number;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
  } {
    const json = entity.toJSON();
    return {
      id: json.id,
      userId: json.userId,
      status: json.status,
      rawRows: json.rawRows,
      mapping: json.mapping,
      fileName: json.fileName,
      rowCount: json.rowCount,
      expiresAt: json.expiresAt,
      createdAt: json.createdAt,
      updatedAt: json.updatedAt,
    };
  },
};
