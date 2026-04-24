"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { auth } from "@/lib/auth/auth";
import { ContactService } from "@/domains/contacts/application/services/contact.service";
import {
  ContactNotFoundError,
  ContactValidationError,
  EmailAlreadyUsedError,
} from "@/domains/contacts/domain/contact-errors";
import type { ContactProps } from "@/domains/contacts/domain/contact.types";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";

export type ActionError = {
  code: string;
  message: string;
  field?: string;
};

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError };

function buildService(): ContactService {
  return new ContactService(new PrismaContactRepository());
}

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

function toActionError(err: unknown): ActionError {
  if (err instanceof EmailAlreadyUsedError) {
    return { code: err.code, message: err.message, field: err.field };
  }
  if (err instanceof ContactValidationError) {
    return { code: err.code, message: err.message, field: err.field };
  }
  if (err instanceof ContactNotFoundError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof z.ZodError) {
    const issue = err.issues[0];
    const field = issue?.path[0] ? String(issue.path[0]) : undefined;
    // Map Zod issue codes to domain error codes for specific fields the UI
    // branches on (contact-form-error-<field>).
    const code =
      field === "email" && issue?.code === "invalid_string"
        ? "INVALID_EMAIL"
        : "VALIDATION_ERROR";
    return {
      code,
      message: issue?.message ?? "Entrada inválida.",
      field,
    };
  }
  console.error("[contact.actions] unexpected error:", err);
  return { code: "INTERNAL_ERROR", message: "Erro interno. Tente novamente." };
}

// ─────────────────────────────────────────────────────────────────────────────
// Schemas for the action boundary
// ─────────────────────────────────────────────────────────────────────────────

const createInputSchema = z.object({
  name: z
    .string({ required_error: "Nome é obrigatório." })
    .min(2, "Nome deve ter pelo menos 2 caracteres.")
    .max(120, "Nome excede 120 caracteres."),
  email: z
    .string()
    .email("Email inválido.")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  phone: z
    .string()
    .max(40, "Telefone excede 40 caracteres.")
    .optional()
    .nullable(),
  company: z
    .string()
    .max(120, "Empresa excede 120 caracteres.")
    .optional()
    .nullable(),
  tags: z.array(z.string()).optional(),
});

const updateInputSchema = createInputSchema.partial().extend({
  id: z.string().min(1),
});

const deleteInputSchema = z.object({ id: z.string().min(1) });

const searchInputSchema = z.object({
  search: z.string().optional(),
  tag: z.string().optional(),
});

// ─────────────────────────────────────────────────────────────────────────────
// Actions
// ─────────────────────────────────────────────────────────────────────────────

export async function createContactAction(
  input: z.infer<typeof createInputSchema>,
): Promise<ActionResult<ContactProps>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;

  try {
    const parsed = createInputSchema.parse(input);
    const service = buildService();
    const contact = await service.create.execute({
      userId: authed.userId,
      ...parsed,
    });
    revalidatePath("/contacts");
    return { ok: true, data: contact.toJSON() };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
}

export async function updateContactAction(
  input: z.infer<typeof updateInputSchema>,
): Promise<ActionResult<ContactProps>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;

  try {
    const parsed = updateInputSchema.parse(input);
    const service = buildService();
    const contact = await service.update.execute({
      userId: authed.userId,
      ...parsed,
    });
    revalidatePath("/contacts");
    return { ok: true, data: contact.toJSON() };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
}

export async function deleteContactAction(
  input: z.infer<typeof deleteInputSchema>,
): Promise<ActionResult<{ id: string }>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;

  try {
    const parsed = deleteInputSchema.parse(input);
    const service = buildService();
    await service.delete.execute({ userId: authed.userId, id: parsed.id });
    revalidatePath("/contacts");
    return { ok: true, data: { id: parsed.id } };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
}

export async function searchContactsAction(
  input: z.infer<typeof searchInputSchema>,
): Promise<ActionResult<ContactProps[]>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;

  try {
    const parsed = searchInputSchema.parse(input);
    const service = buildService();
    const contacts = await service.list.execute({
      userId: authed.userId,
      filters: { search: parsed.search, tag: parsed.tag },
    });
    return { ok: true, data: contacts.map((c) => c.toJSON()) };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
}
