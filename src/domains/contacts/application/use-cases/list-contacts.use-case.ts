import type { Contact } from "@/domains/contacts/domain/contact.entity";
import type { ListContactsFilters } from "@/domains/contacts/domain/contact.types";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";

export type ListContactsUseCaseInput = {
  userId: string;
  filters?: ListContactsFilters;
};

export class ListContactsUseCase {
  constructor(private readonly repo: IContactRepository) {}

  execute(input: ListContactsUseCaseInput): Promise<Contact[]> {
    return this.repo.findManyByUserId(input.userId, input.filters);
  }
}
