import "server-only";

// NOTA INTENCIONAL: O RowValidationService usado neste use case NÃO detecta
// duplicatas dentro do próprio CSV. Duas linhas com o mesmo email passam
// ambas como "valid" no preview e seguem para o commit. Isso é proposital:
// no commit, o INSERT da segunda viola @@unique([userId, email]) em Contact,
// fazendo prisma.$transaction rolar back todas as inserções do batch. É
// exatamente esse comportamento que o critério de aceite "commit é atômico
// (forçando uma falha no meio com email duplicado dentro do CSV) → nenhum
// contact persistido + draft permanece PENDING" exige. Se algum dia
// quisermos detectar dup-in-CSV no preview, isso muda a semântica do teste
// de atomicidade — discutir antes.

import type { ImportDraft } from "@/domains/imports/domain/import-draft.entity";
import {
  ImportDraftExpiredError,
  ImportDraftNotFoundError,
} from "@/domains/imports/domain/import-errors";
import type { RowValidation } from "@/domains/imports/domain/import-draft.types";
import type { IImportDraftRepository } from "@/domains/imports/application/ports/import-draft.repository";
import type { RowValidationResult } from "@/domains/imports/application/services/row-validation.service";
import { RowValidationService } from "@/domains/imports/application/services/row-validation.service";

const PREVIEW_LIMIT = 20;

export type PreviewImportUseCaseInput = {
  id: string;
  userId: string;
};

export type PreviewImportResult = {
  draft: ImportDraft;
  preview: RowValidation[];
  counts: RowValidationResult["counts"];
};

export class PreviewImportUseCase {
  constructor(
    private readonly draftRepo: IImportDraftRepository,
    private readonly rowValidationService: RowValidationService,
  ) {}

  async execute(input: PreviewImportUseCaseInput): Promise<PreviewImportResult> {
    const { id, userId } = input;
    const now = new Date();

    const draft = await this.draftRepo.findById(id, userId);
    if (!draft) {
      throw new ImportDraftNotFoundError(id);
    }

    if (draft.expiresAt <= now) {
      throw new ImportDraftExpiredError(id);
    }

    const { rows, counts } = await this.rowValidationService.validate({
      userId,
      rawRows: draft.rawRows,
      mapping: draft.mapping,
    });

    return {
      draft,
      preview: rows.slice(0, PREVIEW_LIMIT),
      counts,
    };
  }
}
