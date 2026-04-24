import type { Contact } from "@/domains/contacts/domain/contact.entity";
import { ContactNotFoundError } from "@/domains/contacts/domain/contact-errors";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";

export type GetContactUseCaseInput = {
  id: string;
  userId: string;
};

export class GetContactUseCase {
  constructor(private readonly repo: IContactRepository) {}

  async execute(input: GetContactUseCaseInput): Promise<Contact> {
    const contact = await this.repo.findById(input.id, input.userId);
    if (!contact) {
      throw new ContactNotFoundError(input.id);
    }
    return contact;
  }
}
