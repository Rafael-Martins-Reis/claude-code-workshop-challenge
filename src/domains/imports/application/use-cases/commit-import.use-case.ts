import "server-only";

import { randomUUID } from "crypto";

import { Contact } from "@/domains/contacts/domain/contact.entity";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";
// `import type` é concessão consciente: `Prisma.TransactionClient` é apenas
// um tipo (apagado em build). Não cria dependência runtime de @prisma/client
// nesta camada, então não viola a regra "application não conhece infra".
import type { Prisma } from "@prisma/client";
import {
  ImportCommitFailedError,
  ImportDraftExpiredError,
  ImportDraftNotFoundError,
  ImportMappingIncompleteError,
} from "@/domains/imports/domain/import-errors";
import type { IImportDraftRepository } from "@/domains/imports/application/ports/import-draft.repository";
import { RowValidationService } from "@/domains/imports/application/services/row-validation.service";

export type CommitImportUseCaseInput = {
  id: string;
  userId: string;
};

export type CommitImportResult = {
  insertedCount: number;
  droppedCount: number;
};

/** Tipo do wrapper de transação injetado pela Server Action — mantém application/ puro. */
export type TxRunner = <T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
) => Promise<T>;

export class CommitImportUseCase {
  constructor(
    private readonly draftRepo: IImportDraftRepository,
    private readonly contactRepo: IContactRepository,
    private readonly rowValidationService: RowValidationService,
    private readonly txRunner: TxRunner,
  ) {}

  async execute(input: CommitImportUseCaseInput): Promise<CommitImportResult> {
    const { id, userId } = input;
    const now = new Date();

    // 1. Carrega e valida o draft
    const draft = await this.draftRepo.findById(id, userId);
    if (!draft) {
      throw new ImportDraftNotFoundError(id);
    }

    if (draft.expiresAt <= now) {
      throw new ImportDraftExpiredError(id);
    }

    // 2. Verifica que o mapping tem ao menos o campo email
    const hasEmailMapping = Object.values(draft.mapping).some(
      (f) => f === "email",
    );
    if (!hasEmailMapping) {
      throw new ImportMappingIncompleteError();
    }

    // 3. Roda validação (mesma função do preview)
    const { rows, counts } = await this.rowValidationService.validate({
      userId,
      rawRows: draft.rawRows,
      mapping: draft.mapping,
    });

    // 4. Filtra apenas as linhas válidas (descarta invalid + conflict)
    const validRows = rows.filter((r) => r.status === "valid");
    const droppedCount = counts.invalid + counts.conflict;

    // 5. Commit atômico — tx é injetado para manter application/ puro
    try {
      await this.txRunner(async (tx) => {
        for (const row of validRows) {
          const contact = Contact.create({
            id: randomUUID(),
            userId,
            name: row.mapped.name,
            email: row.mapped.email,
            phone: row.mapped.phone,
            company: row.mapped.company,
            tags: row.mapped.tags,
          });
          await this.contactRepo.create(contact, tx);
        }

        draft.markCommitted();
        await this.draftRepo.update(draft, tx);
      });
    } catch (err) {
      // Detecta unique violation do Prisma (P2002) sem importar a classe
      // runtime — application/ não pode importar @prisma/client em runtime.
      // Isso cobre o cenário de dup-in-CSV: a 2ª linha com mesmo email viola
      // @@unique([userId, email]) e a transação inteira é revertida.
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code: unknown }).code === "P2002"
      ) {
        throw new ImportCommitFailedError();
      }
      throw err;
    }

    return {
      insertedCount: validRows.length,
      droppedCount,
    };
  }
}
