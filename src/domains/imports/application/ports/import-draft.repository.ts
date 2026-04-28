import "server-only";

// `import type` é concessão consciente: `Prisma.TransactionClient` é apenas
// um tipo (apagado em build). Não cria dependência runtime de @prisma/client
// nesta camada, então não viola a regra "application não conhece infra".
import type { Prisma } from "@prisma/client";

import type { ImportDraft } from "@/domains/imports/domain/import-draft.entity";

export interface IImportDraftRepository {
  findById(id: string, userId: string): Promise<ImportDraft | null>;
  findActivePending(userId: string, now: Date): Promise<ImportDraft | null>;
  discardActivePending(userId: string, now: Date): Promise<void>;
  create(draft: ImportDraft): Promise<ImportDraft>;
  /** tx opcional para uso dentro de prisma.$transaction no commit. */
  update(draft: ImportDraft, tx?: Prisma.TransactionClient): Promise<ImportDraft>;
}
