import "server-only";

import type { ImportDraft } from "@/domains/imports/domain/import-draft.entity";
import {
  ImportDraftExpiredError,
  ImportDraftNotFoundError,
} from "@/domains/imports/domain/import-errors";
import type { Mapping } from "@/domains/imports/domain/import-draft.types";
import type { IImportDraftRepository } from "@/domains/imports/application/ports/import-draft.repository";

export type UpdateMappingUseCaseInput = {
  id: string;
  userId: string;
  mapping: Mapping;
};

export class UpdateMappingUseCase {
  constructor(private readonly draftRepo: IImportDraftRepository) {}

  async execute(input: UpdateMappingUseCaseInput): Promise<ImportDraft> {
    const { id, userId, mapping } = input;
    const now = new Date();

    const draft = await this.draftRepo.findById(id, userId);
    if (!draft) {
      throw new ImportDraftNotFoundError(id);
    }

    if (draft.expiresAt <= now) {
      throw new ImportDraftExpiredError(id);
    }

    draft.update({ mapping });
    return this.draftRepo.update(draft);
  }
}
