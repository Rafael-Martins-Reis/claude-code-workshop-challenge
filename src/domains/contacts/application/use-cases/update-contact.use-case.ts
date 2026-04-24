import { Contact } from "@/domains/contacts/domain/contact.entity";
import { ContactNotFoundError } from "@/domains/contacts/domain/contact-errors";
import type { UpdateContactInput } from "@/domains/contacts/domain/contact.types";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";

export type UpdateContactUseCaseInput = UpdateContactInput & {
  id: string;
  userId: string;
};

export class UpdateContactUseCase {
  constructor(private readonly repo: IContactRepository) {}

  async execute(input: UpdateContactUseCaseInput): Promise<Contact> {
    const existing = await this.repo.findById(input.id, input.userId);
    if (!existing) {
      throw new ContactNotFoundError(input.id);
    }

    existing.update({
      name: input.name,
      email: input.email,
      phone: input.phone,
      company: input.company,
      tags: input.tags,
    });

    return this.repo.update(existing);
  }
}
