import "server-only";

import { randomUUID } from "crypto";

import { Contact } from "@/domains/contacts/domain/contact.entity";
import { ContactValidationError } from "@/domains/contacts/domain/contact-errors";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";
import type {
  MappedContactRow,
  Mapping,
  RawRow,
  RowValidation,
  RowValidationIssue,
} from "@/domains/imports/domain/import-draft.types";

// NOTA INTENCIONAL: O RowValidationService NÃO detecta duplicatas dentro do
// próprio CSV. Duas linhas com o mesmo email passam ambas como "valid" no
// preview e seguem para o commit. Isso é proposital: no commit, o INSERT da
// segunda viola @@unique([userId, email]) em Contact, fazendo
// prisma.$transaction rolar back todas as inserções do batch. É exatamente
// esse comportamento que o critério de aceite "commit é atômico (forçando uma
// falha no meio com email duplicado dentro do CSV) → nenhum contact persistido
// + draft permanece PENDING" exige. Se algum dia quisermos detectar
// dup-in-CSV no preview, isso muda a semântica do teste de atomicidade —
// discutir antes.

export type RowValidationResult = {
  rows: RowValidation[];
  counts: {
    total: number;
    valid: number;
    invalid: number;
    conflict: number;
  };
};

function extractMappedRow(raw: RawRow, mapping: Mapping): MappedContactRow {
  let name = "";
  let email: string | null = null;
  let phone: string | null = null;
  let company: string | null = null;
  let rawTags = "";

  for (const [header, field] of Object.entries(mapping)) {
    if (!field) continue;
    const value = (raw[header] ?? "").trim();
    switch (field) {
      case "name":
        name = value;
        break;
      case "email":
        email = value || null;
        break;
      case "phone":
        phone = value || null;
        break;
      case "company":
        company = value || null;
        break;
      case "tags":
        rawTags = value;
        break;
    }
  }

  const tags =
    rawTags
      .split(/[,;]/)
      .map((t) => t.trim())
      .filter(Boolean) ?? [];

  return { name, email, phone, company, tags };
}

export class RowValidationService {
  constructor(private readonly contactRepo: IContactRepository) {}

  async validate(input: {
    userId: string;
    rawRows: RawRow[];
    mapping: Mapping;
  }): Promise<RowValidationResult> {
    const { userId, rawRows, mapping } = input;

    const rows: RowValidation[] = [];
    const validEmailsSet: string[] = [];

    // Passo 1: validar cada linha individualmente via Contact.create
    for (let idx = 0; idx < rawRows.length; idx++) {
      const raw = rawRows[idx];
      const mapped = extractMappedRow(raw, mapping);
      const issues: RowValidationIssue[] = [];
      let status: "valid" | "invalid" = "valid";

      try {
        Contact.create({
          id: randomUUID(),
          userId,
          name: mapped.name,
          email: mapped.email,
          phone: mapped.phone,
          company: mapped.company,
          tags: mapped.tags,
        });
      } catch (err) {
        status = "invalid";
        if (err instanceof ContactValidationError) {
          issues.push({
            code: err.code,
            field: err.field,
            message: err.message,
          });
        } else {
          issues.push({ code: "VALIDATION_ERROR", message: "Linha inválida." });
        }
      }

      if (status === "valid" && mapped.email) {
        validEmailsSet.push(mapped.email.toLowerCase());
      }

      rows.push({ index: idx, raw, mapped, status, issues });
    }

    // Passo 2: detectar conflitos com contatos existentes (uma única query)
    if (validEmailsSet.length > 0) {
      const existingContacts = await this.contactRepo.findByEmails(
        userId,
        validEmailsSet,
      );

      if (existingContacts.length > 0) {
        const existingEmails = new Set(
          existingContacts
            .map((c) => c.email?.toLowerCase())
            .filter(Boolean),
        );

        for (const row of rows) {
          if (
            row.status === "valid" &&
            row.mapped.email &&
            existingEmails.has(row.mapped.email.toLowerCase())
          ) {
            row.status = "conflict";
            row.issues.push({
              code: "EMAIL_CONFLICT",
              field: "email",
              message: `E-mail "${row.mapped.email}" já existe nos seus contatos.`,
            });
          }
        }
      }
    }

    const counts = rows.reduce(
      (acc, r) => {
        acc.total++;
        acc[r.status]++;
        return acc;
      },
      { total: 0, valid: 0, invalid: 0, conflict: 0 },
    );

    return { rows, counts };
  }
}
