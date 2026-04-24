export class ContactValidationError extends Error {
  static readonly code: string = "CONTACT_VALIDATION_ERROR";
  readonly code: string = ContactValidationError.code;
  readonly field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.name = "ContactValidationError";
    this.field = field;
  }
}

export class InvalidEmailError extends ContactValidationError {
  static readonly code: string = "INVALID_EMAIL";
  readonly code: string = InvalidEmailError.code;

  constructor() {
    super("Email inválido.", "email");
    this.name = "InvalidEmailError";
  }
}

export class EmailAlreadyUsedError extends Error {
  static readonly code = "EMAIL_ALREADY_USED";
  readonly code = EmailAlreadyUsedError.code;
  readonly field = "email";

  constructor(email: string) {
    super(`Email "${email}" já está em uso.`);
    this.name = "EmailAlreadyUsedError";
  }
}

export class ContactNotFoundError extends Error {
  static readonly code = "CONTACT_NOT_FOUND";
  readonly code = ContactNotFoundError.code;

  constructor(id: string) {
    super(`Contato ${id} não encontrado.`);
    this.name = "ContactNotFoundError";
  }
}
