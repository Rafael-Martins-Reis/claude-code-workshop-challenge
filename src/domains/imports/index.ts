// Public API do domínio imports.
// Presentation (app routes) deve importar daqui ou de
// presentation/actions/import.actions — nunca da infrastructure.

export { ImportDraft } from "./domain/import-draft.entity";

export {
  ImportDraftExpiredError,
  ImportDraftNotFoundError,
  ImportDraftStateError,
  ImportFileTooLargeError,
  ImportInvalidCsvError,
  ImportInvalidMimeError,
  ImportMappingIncompleteError,
} from "./domain/import-errors";

export type {
  ContactField,
  CreateImportDraftInput,
  DraftStatus,
  ImportDraftProps,
  MappedContactRow,
  Mapping,
  RawRow,
  RowValidation,
  RowValidationIssue,
  RowValidationStatus,
} from "./domain/import-draft.types";

export { ImportService } from "./application/services/import.service";
export type { IImportDraftRepository } from "./application/ports/import-draft.repository";

export { PrismaImportDraftRepository } from "./infrastructure/prisma-import-draft.repository";

export {
  createImportDraftAction,
  updateMappingAction,
  previewImportAction,
  commitImportAction,
  discardImportAction,
} from "./presentation/actions/import.actions";

export type {
  ActionError,
  ActionResult,
  ImportDraftDTO,
  ImportPreviewDTO,
} from "./presentation/actions/import.types";
