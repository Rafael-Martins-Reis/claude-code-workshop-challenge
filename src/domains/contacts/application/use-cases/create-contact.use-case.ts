import { randomUUID } from "crypto";

import { Contact } from "@/domains/contacts/domain/contact.entity";
import { EmailAlreadyUsedError } from "@/domains/contacts/domain/contact-errors";
import type { CreateContactInput } from "@/domains/contacts/domain/contact.types";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";

export type CreateContactUseCaseInput = CreateContactInput;

export class CreateContactUseCase {
  constructor(private readonly repo: IContactRepository) {}

  async execute(input: CreateContactUseCaseInput): Promise<Contact> {
    const contact = Contact.create({
      id: randomUUID(),
      userId: input.userId,
      name: input.name,
      email: input.email ?? null,
      phone: input.phone ?? null,
      company: input.company ?? null,
      tags: input.tags ?? [],
    });

    if (contact.email) {
      const existing = await this.repo.findByEmail(input.userId, contact.email);
      if (existing) {
        throw new EmailAlreadyUsedError(contact.email);
      }
    }

    return this.repo.create(contact);
  }
}
