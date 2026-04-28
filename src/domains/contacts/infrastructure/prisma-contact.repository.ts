import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { Contact } from "@/domains/contacts/domain/contact.entity";
import type { ListContactsFilters } from "@/domains/contacts/domain/contact.types";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";

import { ContactMapper } from "./mappers/contact.mapper";

export class PrismaContactRepository implements IContactRepository {
  async findById(id: string, userId: string): Promise<Contact | null> {
    const row = await prisma.contact.findFirst({ where: { id, userId } });
    return row ? ContactMapper.toDomain(row) : null;
  }

  async findByEmail(userId: string, email: string): Promise<Contact | null> {
    const row = await prisma.contact.findFirst({
      where: { userId, email: { equals: email, mode: "insensitive" } },
    });
    return row ? ContactMapper.toDomain(row) : null;
  }

  async findManyByUserId(
    userId: string,
    filters?: ListContactsFilters,
  ): Promise<Contact[]> {
    const where: Prisma.ContactWhereInput = { userId };

    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { company: { contains: q, mode: "insensitive" } },
      ];
    }

    if (filters?.tag && filters.tag.trim()) {
      where.tags = { has: filters.tag.trim().toLowerCase() };
    }

    const rows = await prisma.contact.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    return rows.map(ContactMapper.toDomain);
  }

  async findByEmails(userId: string, emails: string[]): Promise<Contact[]> {
    if (emails.length === 0) return [];
    // Prisma 6 não suporta `{ in: [...], mode: "insensitive" }` na mesma
    // cláusula — `mode` só vale para operadores escalares. Usamos OR de
    // `equals + insensitive`, mesmo padrão do findByEmail singular acima.
    const rows = await prisma.contact.findMany({
      where: {
        userId,
        OR: emails.map((email) => ({
          email: { equals: email, mode: "insensitive" as const },
        })),
      },
    });
    return rows.map(ContactMapper.toDomain);
  }

  async create(contact: Contact, tx?: Prisma.TransactionClient): Promise<Contact> {
    const client = tx ?? prisma;
    const data = ContactMapper.toPersistence(contact);
    const row = await client.contact.create({ data });
    return ContactMapper.toDomain(row);
  }

  async update(contact: Contact): Promise<Contact> {
    const data = ContactMapper.toPersistence(contact);
    const row = await prisma.contact.update({
      where: { id: data.id },
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        company: data.company,
        tags: data.tags,
        updatedAt: data.updatedAt,
      },
    });
    return ContactMapper.toDomain(row);
  }

  async delete(id: string, userId: string): Promise<void> {
    await prisma.contact.deleteMany({ where: { id, userId } });
  }
}
