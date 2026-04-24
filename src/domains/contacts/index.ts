// Public API of the `contacts` domain.
// Presentation (app routes) should import from here or from
// `presentation/actions/contact.actions` — never from infrastructure.

export { Contact } from "./domain/contact.entity";
export {
  ContactNotFoundError,
  ContactValidationError,
} from "./domain/contact-errors";
export type {
  ContactProps,
  CreateContactInput,
  UpdateContactInput,
  ListContactsFilters,
} from "./domain/contact.types";

export { ContactService } from "./application/services/contact.service";
export type { IContactRepository } from "./application/ports/contact.repository";

export { PrismaContactRepository } from "./infrastructure/prisma-contact.repository";

export {
  createContactAction,
  updateContactAction,
  deleteContactAction,
  searchContactsAction,
} from "./presentation/actions/contact.actions";
export type { ActionResult, ActionError } from "./presentation/actions/contact.actions";
