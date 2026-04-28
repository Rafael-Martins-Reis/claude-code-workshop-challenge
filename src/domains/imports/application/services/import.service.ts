import "server-only";

import type { IImportDraftRepository } from "@/domains/imports/application/ports/import-draft.repository";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";
import type { TxRunner } from "@/domains/imports/application/use-cases/commit-import.use-case";

import { CreateImportDraftUseCase } from "@/domains/imports/application/use-cases/create-import-draft.use-case";
import { UpdateMappingUseCase } from "@/domains/imports/application/use-cases/update-mapping.use-case";
import { PreviewImportUseCase } from "@/domains/imports/application/use-cases/preview-import.use-case";
import { CommitImportUseCase } from "@/domains/imports/application/use-cases/commit-import.use-case";
import { DiscardImportUseCase } from "@/domains/imports/application/use-cases/discard-import.use-case";
import { RowValidationService } from "@/domains/imports/application/services/row-validation.service";

/**
 * Agrega os use cases do domínio de importação via DI manual.
 * Nunca faz lógica — só orquestra construtores.
 */
export class ImportService {
  readonly createDraft: CreateImportDraftUseCase;
  readonly updateMapping: UpdateMappingUseCase;
  readonly preview: PreviewImportUseCase;
  readonly commit: CommitImportUseCase;
  readonly discard: DiscardImportUseCase;

  constructor(
    draftRepo: IImportDraftRepository,
    contactRepo: IContactRepository,
    txRunner: TxRunner,
  ) {
    const rowValidationService = new RowValidationService(contactRepo);

    this.createDraft = new CreateImportDraftUseCase(draftRepo);
    this.updateMapping = new UpdateMappingUseCase(draftRepo);
    this.preview = new PreviewImportUseCase(draftRepo, rowValidationService);
    this.commit = new CommitImportUseCase(
      draftRepo,
      contactRepo,
      rowValidationService,
      txRunner,
    );
    this.discard = new DiscardImportUseCase(draftRepo);
  }
}
