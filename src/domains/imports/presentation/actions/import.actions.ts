"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { ImportService } from "@/domains/imports/application/services/import.service";
import { PrismaImportDraftRepository } from "@/domains/imports/infrastructure/prisma-import-draft.repository";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";
import {
  ImportCommitFailedError,
  ImportDraftExpiredError,
  ImportDraftNotFoundError,
  ImportDraftStateError,
  ImportFileTooLargeError,
  ImportInvalidCsvError,
  ImportInvalidMimeError,
  ImportMappingIncompleteError,
} from "@/domains/imports/domain/import-errors";
import {
  commitInputSchema,
  discardInputSchema,
  previewInputSchema,
  updateMappingInputSchema,
} from "@/domains/imports/application/dto/import.dto";
import type {
  ActionError,
  ActionResult,
  ImportPreviewDTO,
} from "./import.types";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

async function requireUserId(): Promise<
  { ok: true; userId: string } | { ok: false; error: ActionError }
> {
  const session = await auth();
  if (!session?.user?.id) {
    return {
      ok: false,
      error: { code: "UNAUTHENTICATED", message: "Sessão expirada." },
    };
  }
  return { ok: true, userId: session.user.id };
}

function buildService(): ImportService {
  return new ImportService(
    new PrismaImportDraftRepository(),
    new PrismaContactRepository(),
    prisma.$transaction.bind(prisma),
  );
}

function toImportActionError(err: unknown): ActionError {
  if (err instanceof ImportFileTooLargeError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof ImportInvalidMimeError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof ImportInvalidCsvError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof ImportDraftNotFoundError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof ImportDraftExpiredError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof ImportMappingIncompleteError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof ImportDraftStateError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof ImportCommitFailedError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof z.ZodError) {
    const issue = err.issues[0];
    return {
      code: "VALIDATION_ERROR",
      message: issue?.message ?? "Entrada inválida.",
      field: issue?.path[0] ? String(issue.path[0]) : undefined,
    };
  }
  // Erro desconhecido (Prisma, rede, bug). Loga o erro completo no servidor
  // para debug — o cliente recebe apenas INTERNAL_ERROR (sem vazar detalhes).
  const errInfo = err instanceof Error
    ? { name: err.name, message: err.message, stack: err.stack }
    : err;
  console.error("[import.actions] UNEXPECTED ERROR:", errInfo);
  return { code: "INTERNAL_ERROR", message: "Erro interno. Tente novamente." };
}

// ─────────────────────────────────────────────────────────────────────────────
// Upload schema (na borda da action — envolve FormData / File)
// ─────────────────────────────────────────────────────────────────────────────

const uploadSchema = z.object({
  file: z.instanceof(File, { message: "Arquivo CSV é obrigatório." }),
});

// ─────────────────────────────────────────────────────────────────────────────
// Actions
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Recebe um FormData com campo "file", valida tamanho/MIME ANTES de ler os
 * bytes, parseia o CSV, cria o ImportDraft e devolve a preview completa em
 * um único round-trip.
 */
export async function createImportDraftAction(
  formData: FormData,
): Promise<ActionResult<ImportPreviewDTO>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;

  try {
    // 1. Extrai e tipa o File sem ler bytes ainda
    const parsed = uploadSchema.safeParse({ file: formData.get("file") });
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: "IMPORT_INVALID_CSV",
          message: parsed.error.issues[0]?.message ?? "Arquivo obrigatório.",
        },
      };
    }

    const file = parsed.data.file;

    // 2. Valida tamanho via metadado — NÃO lê arrayBuffer ainda
    if (file.size > 2 * 1024 * 1024) {
      return {
        ok: false,
        error: {
          code: ImportFileTooLargeError.code,
          message: "Arquivo excede o limite de 2MB.",
        },
      };
    }

    // 3. Valida MIME (com fallback de extensão para application/octet-stream)
    const mime = file.type;
    const allowedMimes = ["text/csv", "application/vnd.ms-excel"];
    const isCsvByExt = file.name.toLowerCase().endsWith(".csv");
    if (!allowedMimes.includes(mime) && !(mime === "application/octet-stream" && isCsvByExt)) {
      return {
        ok: false,
        error: {
          code: ImportInvalidMimeError.code,
          message: "Tipo de arquivo inválido. Envie um arquivo CSV.",
        },
      };
    }

    // 4. Só agora carrega bytes — já sabemos que é ≤ 2MB e CSV
    const buffer = Buffer.from(await file.arrayBuffer());

    const service = buildService();
    const draft = await service.createDraft.execute({
      userId: authed.userId,
      file: { name: file.name, size: file.size, mime, buffer },
    });

    // 5. Devolve preview no mesmo round-trip
    const { preview, counts } = await service.preview.execute({
      id: draft.id,
      userId: authed.userId,
    });

    revalidatePath("/contacts/import");
    return {
      ok: true,
      data: { draft: draft.toJSON(), preview, counts },
    };
  } catch (err) {
    return { ok: false, error: toImportActionError(err) };
  }
}

/**
 * Atualiza o mapping E re-roda a preview server-side, devolvendo tudo em
 * um único round-trip.
 */
export async function updateMappingAction(
  input: z.infer<typeof updateMappingInputSchema>,
): Promise<ActionResult<ImportPreviewDTO>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;

  try {
    const parsed = updateMappingInputSchema.parse(input);

    // Converte null → undefined: o schema Zod aceita null (coluna ignorada),
    // mas o tipo Mapping usa undefined para campos não mapeados.
    const mapping: import("@/domains/imports/domain/import-draft.types").Mapping = {};
    for (const [header, field] of Object.entries(parsed.mapping)) {
      if (field !== null) {
        mapping[header] = field;
      }
    }

    const service = buildService();
    const draft = await service.updateMapping.execute({
      id: parsed.id,
      userId: authed.userId,
      mapping,
    });

    const { preview, counts } = await service.preview.execute({
      id: draft.id,
      userId: authed.userId,
    });

    revalidatePath("/contacts/import");
    return {
      ok: true,
      data: { draft: draft.toJSON(), preview, counts },
    };
  } catch (err) {
    return { ok: false, error: toImportActionError(err) };
  }
}

/** Reload manual da preview (útil em retomada de draft existente). */
export async function previewImportAction(
  input: z.infer<typeof previewInputSchema>,
): Promise<ActionResult<ImportPreviewDTO>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;

  try {
    const parsed = previewInputSchema.parse(input);
    const service = buildService();
    const { draft, preview, counts } = await service.preview.execute({
      id: parsed.id,
      userId: authed.userId,
    });

    return {
      ok: true,
      data: { draft: draft.toJSON(), preview, counts },
    };
  } catch (err) {
    return { ok: false, error: toImportActionError(err) };
  }
}

/**
 * Commit atômico: insere contatos válidos e marca o draft como COMMITTED.
 * NÃO chama redirect() — o cliente é responsável pela navegação.
 */
export async function commitImportAction(
  input: z.infer<typeof commitInputSchema>,
): Promise<ActionResult<{ insertedCount: number; droppedCount: number }>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;

  try {
    const parsed = commitInputSchema.parse(input);
    const service = buildService();
    const result = await service.commit.execute({
      id: parsed.id,
      userId: authed.userId,
    });

    revalidatePath("/contacts");
    revalidatePath("/contacts/import");
    return { ok: true, data: result };
  } catch (err) {
    return { ok: false, error: toImportActionError(err) };
  }
}

/** Marca o draft como DISCARDED. */
export async function discardImportAction(
  input: z.infer<typeof discardInputSchema>,
): Promise<ActionResult<{ id: string }>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;

  try {
    const parsed = discardInputSchema.parse(input);
    const service = buildService();
    const result = await service.discard.execute({
      id: parsed.id,
      userId: authed.userId,
    });

    revalidatePath("/contacts/import");
    return { ok: true, data: result };
  } catch (err) {
    return { ok: false, error: toImportActionError(err) };
  }
}

