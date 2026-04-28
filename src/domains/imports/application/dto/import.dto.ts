import "server-only";

import { z } from "zod";

export const contactFieldSchema = z.enum([
  "name",
  "email",
  "phone",
  "company",
  "tags",
]);

/**
 * Schema do mapping: Record<csvHeader, ContactField | null>.
 * null significa "ignorar essa coluna".
 */
export const mappingSchema = z.record(
  z.string(),
  contactFieldSchema.nullable(),
);

export const updateMappingInputSchema = z.object({
  id: z.string().min(1, "ID do rascunho é obrigatório."),
  mapping: mappingSchema,
});

export const previewInputSchema = z.object({
  id: z.string().min(1, "ID do rascunho é obrigatório."),
});

export const commitInputSchema = z.object({
  id: z.string().min(1, "ID do rascunho é obrigatório."),
});

export const discardInputSchema = z.object({
  id: z.string().min(1, "ID do rascunho é obrigatório."),
});

export type UpdateMappingInput = z.infer<typeof updateMappingInputSchema>;
export type PreviewInput = z.infer<typeof previewInputSchema>;
export type CommitInput = z.infer<typeof commitInputSchema>;
export type DiscardInput = z.infer<typeof discardInputSchema>;
