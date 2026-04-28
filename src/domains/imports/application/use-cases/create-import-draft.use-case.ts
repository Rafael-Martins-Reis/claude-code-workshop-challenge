import "server-only";

import { randomUUID } from "crypto";

import { ImportDraft } from "@/domains/imports/domain/import-draft.entity";
import {
  ImportFileTooLargeError,
  ImportInvalidMimeError,
} from "@/domains/imports/domain/import-errors";
import type { IImportDraftRepository } from "@/domains/imports/application/ports/import-draft.repository";
import { parseCsv } from "@/domains/imports/application/services/csv-parser.service";
import { autodetectMapping } from "@/domains/imports/application/services/column-autodetect.service";

const MAX_SIZE_BYTES = 2 * 1024 * 1024; // 2MB
const ALLOWED_MIMES = ["text/csv", "application/vnd.ms-excel"];

export type CreateImportDraftUseCaseInput = {
  userId: string;
  file: {
    name: string;
    size: number;
    mime: string;
    buffer: Buffer;
  };
};

export class CreateImportDraftUseCase {
  constructor(private readonly draftRepo: IImportDraftRepository) {}

  async execute(input: CreateImportDraftUseCaseInput): Promise<ImportDraft> {
    const { userId, file } = input;

    // Defesa em profundidade: valida tamanho e MIME (a action já valida antes
    // de ler o buffer; aqui garantimos a invariante independente do chamador).
    if (file.size > MAX_SIZE_BYTES) {
      throw new ImportFileTooLargeError(2);
    }

    const isCsvByExtension = file.name.toLowerCase().endsWith(".csv");
    const isMimeValid =
      ALLOWED_MIMES.includes(file.mime) ||
      (file.mime === "application/octet-stream" && isCsvByExtension);

    if (!isMimeValid) {
      throw new ImportInvalidMimeError();
    }

    const { rows, headers } = parseCsv(file.buffer);
    const mapping = autodetectMapping(headers);

    const now = new Date();

    // Garante invariante "no máximo 1 PENDING ativo por usuário".
    await this.draftRepo.discardActivePending(userId, now);

    const draft = ImportDraft.create({
      id: randomUUID(),
      userId,
      rawRows: rows,
      mapping,
      fileName: file.name,
      rowCount: rows.length,
      now,
    });

    return this.draftRepo.create(draft);
  }
}
