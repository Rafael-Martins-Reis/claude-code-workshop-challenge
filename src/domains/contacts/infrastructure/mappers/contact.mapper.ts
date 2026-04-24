import type { Contact as PrismaContact } from "@prisma/client";

import { Contact } from "@/domains/contacts/domain/contact.entity";

export const ContactMapper = {
  toDomain(row: PrismaContact): Contact {
    return Contact.fromPersistence({
      id: row.id,
      userId: row.userId,
      name: row.name,
      email: row.email,
      phone: row.phone,
      company: row.company,
      tags: [...row.tags],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  },

  toPersistence(entity: Contact): {
    id: string;
    userId: string;
    name: string;
    email: string | null;
    phone: string | null;
    company: string | null;
    tags: string[];
    createdAt: Date;
    updatedAt: Date;
  } {
    const json = entity.toJSON();
    return {
      id: json.id,
      userId: json.userId,
      name: json.name,
      email: json.email,
      phone: json.phone,
      company: json.company,
      tags: json.tags,
      createdAt: json.createdAt,
      updatedAt: json.updatedAt,
    };
  },
};
