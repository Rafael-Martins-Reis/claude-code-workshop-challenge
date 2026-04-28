import type { Prisma } from "@prisma/client";

import type { Contact } from "@/domains/contacts/domain/contact.entity";
import type { ListContactsFilters } from "@/domains/contacts/domain/contact.types";

export interface IContactRepository {
  findById(id: string, userId: string): Promise<Contact | null>;
  findByEmail(userId: string, email: string): Promise<Contact | null>;
  /** Busca contatos por lista de emails — usado pelo RowValidationService para detectar conflitos. */
  findByEmails(userId: string, emails: string[]): Promise<Contact[]>;
  findManyByUserId(
    userId: string,
    filters?: ListContactsFilters,
  ): Promise<Contact[]>;
  /** tx opcional para uso dentro de prisma.$transaction no commit de import. */
  create(contact: Contact, tx?: Prisma.TransactionClient): Promise<Contact>;
  update(contact: Contact): Promise<Contact>;
  delete(id: string, userId: string): Promise<void>;
}
