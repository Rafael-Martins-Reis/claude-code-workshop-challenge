import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { ImportDraft } from "@/domains/imports/domain/import-draft.entity";
import type { IImportDraftRepository } from "@/domains/imports/application/ports/import-draft.repository";
import { ImportDraftMapper } from "./mappers/import-draft.mapper";

export class PrismaImportDraftRepository implements IImportDraftRepository {
  async findById(id: string, userId: string): Promise<ImportDraft | null> {
    const row = await prisma.importDraft.findFirst({ where: { id, userId } });
    return row ? ImportDraftMapper.toDomain(row) : null;
  }

  async findActivePending(userId: string, now: Date): Promise<ImportDraft | null> {
    const row = await prisma.importDraft.findFirst({
      where: {
        userId,
        status: "PENDING",
        expiresAt: { gt: now },
      },
      orderBy: { createdAt: "desc" },
    });
    return row ? ImportDraftMapper.toDomain(row) : null;
  }

  async discardActivePending(userId: string, now: Date): Promise<void> {
    await prisma.importDraft.updateMany({
      where: {
        userId,
        status: "PENDING",
        expiresAt: { gt: now },
      },
      data: { status: "DISCARDED" },
    });
  }

  async create(draft: ImportDraft): Promise<ImportDraft> {
    const data = ImportDraftMapper.toPersistence(draft);
    const row = await prisma.importDraft.create({ data });
    return ImportDraftMapper.toDomain(row);
  }

  async update(
    draft: ImportDraft,
    tx?: Prisma.TransactionClient,
  ): Promise<ImportDraft> {
    const client = tx ?? prisma;
    const data = ImportDraftMapper.toPersistence(draft);
    const row = await client.importDraft.update({
      where: { id: data.id },
      data: {
        status: data.status,
        rawRows: data.rawRows,
        mapping: data.mapping as Prisma.InputJsonValue,
        fileName: data.fileName,
        rowCount: data.rowCount,
        expiresAt: data.expiresAt,
        updatedAt: data.updatedAt,
      },
    });
    return ImportDraftMapper.toDomain(row);
  }
}
