import "server-only";

import {
  ImportDraftNotFoundError,
} from "@/domains/imports/domain/import-errors";
import type { IImportDraftRepository } from "@/domains/imports/application/ports/import-draft.repository";

export type DiscardImportUseCaseInput = {
  id: string;
  userId: string;
};

export class DiscardImportUseCase {
  constructor(private readonly draftRepo: IImportDraftRepository) {}

  async execute(input: DiscardImportUseCaseInput): Promise<{ id: string }> {
    const { id, userId } = input;

    const draft = await this.draftRepo.findById(id, userId);
    if (!draft) {
      throw new ImportDraftNotFoundError(id);
    }

    draft.markDiscarded();
    await this.draftRepo.update(draft);

    return { id: draft.id };
  }
}
