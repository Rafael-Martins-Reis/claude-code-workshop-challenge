import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";
import { CreateContactUseCase } from "@/domains/contacts/application/use-cases/create-contact.use-case";
import { UpdateContactUseCase } from "@/domains/contacts/application/use-cases/update-contact.use-case";
import { DeleteContactUseCase } from "@/domains/contacts/application/use-cases/delete-contact.use-case";
import { ListContactsUseCase } from "@/domains/contacts/application/use-cases/list-contacts.use-case";
import { GetContactUseCase } from "@/domains/contacts/application/use-cases/get-contact.use-case";

/**
 * Aggregates the contact use cases into a single object.
 * Use cases receive the repo via manual DI — keeps the service thin
 * and easy to reason about in a workshop setting.
 */
export class ContactService {
  readonly create: CreateContactUseCase;
  readonly update: UpdateContactUseCase;
  readonly delete: DeleteContactUseCase;
  readonly list: ListContactsUseCase;
  readonly get: GetContactUseCase;

  constructor(repo: IContactRepository) {
    this.create = new CreateContactUseCase(repo);
    this.update = new UpdateContactUseCase(repo);
    this.delete = new DeleteContactUseCase(repo);
    this.list = new ListContactsUseCase(repo);
    this.get = new GetContactUseCase(repo);
  }
}
