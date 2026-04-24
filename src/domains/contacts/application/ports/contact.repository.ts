import type { Contact } from "@/domains/contacts/domain/contact.entity";
import type { ListContactsFilters } from "@/domains/contacts/domain/contact.types";

export interface IContactRepository {
  findById(id: string, userId: string): Promise<Contact | null>;
  findByEmail(userId: string, email: string): Promise<Contact | null>;
  findManyByUserId(
    userId: string,
    filters?: ListContactsFilters,
  ): Promise<Contact[]>;
  create(contact: Contact): Promise<Contact>;
  update(contact: Contact): Promise<Contact>;
  delete(id: string, userId: string): Promise<void>;
}
