import "server-only";

export class ImportFileTooLargeError extends Error {
  static readonly code = "IMPORT_FILE_TOO_LARGE";
  readonly code = ImportFileTooLargeError.code;

  constructor(maxMb = 2) {
    super(`Arquivo excede o limite de ${maxMb}MB.`);
    this.name = "ImportFileTooLargeError";
  }
}

export class ImportInvalidMimeError extends Error {
  static readonly code = "IMPORT_INVALID_MIME";
  readonly code = ImportInvalidMimeError.code;

  constructor() {
    super("Tipo de arquivo inválido. Envie um arquivo CSV.");
    this.name = "ImportInvalidMimeError";
  }
}

export class ImportInvalidCsvError extends Error {
  static readonly code = "IMPORT_INVALID_CSV";
  readonly code = ImportInvalidCsvError.code;

  constructor(detail?: string) {
    super(detail ?? "Arquivo CSV inválido ou sem cabeçalho.");
    this.name = "ImportInvalidCsvError";
  }
}

export class ImportDraftNotFoundError extends Error {
  static readonly code = "IMPORT_DRAFT_NOT_FOUND";
  readonly code = ImportDraftNotFoundError.code;

  constructor(id: string) {
    super(`Rascunho de importação "${id}" não encontrado.`);
    this.name = "ImportDraftNotFoundError";
  }
}

export class ImportDraftExpiredError extends Error {
  static readonly code = "IMPORT_DRAFT_EXPIRED";
  readonly code = ImportDraftExpiredError.code;

  constructor(id: string) {
    super(`Rascunho de importação "${id}" expirou. Inicie um novo upload.`);
    this.name = "ImportDraftExpiredError";
  }
}

export class ImportMappingIncompleteError extends Error {
  static readonly code = "IMPORT_MAPPING_INCOMPLETE";
  readonly code = ImportMappingIncompleteError.code;

  constructor() {
    super("O mapeamento deve incluir ao menos a coluna de e-mail.");
    this.name = "ImportMappingIncompleteError";
  }
}

export class ImportDraftStateError extends Error {
  static readonly code = "IMPORT_DRAFT_INVALID_STATE";
  readonly code = ImportDraftStateError.code;

  constructor(message: string) {
    super(message);
    this.name = "ImportDraftStateError";
  }
}

export class ImportCommitFailedError extends Error {
  static readonly code = "IMPORT_COMMIT_FAILED";
  readonly code = ImportCommitFailedError.code;

  constructor(message?: string) {
    super(
      message ??
        "Importação cancelada: emails duplicados detectados. Revise o CSV ou os contatos existentes e tente novamente.",
    );
    this.name = "ImportCommitFailedError";
  }
}
