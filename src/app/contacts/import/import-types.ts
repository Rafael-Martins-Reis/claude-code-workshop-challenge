/**
 * Tipos compartilhados para a presentation layer de import (client-safe).
 * Replica os shapes do domínio sem importar "server-only".
 * Os valores efetivos vêm das Server Actions (import.actions.ts) como DTOs serializados.
 */

export type ContactField = "name" | "email" | "phone" | "company" | "tags";

export type Mapping = Partial<Record<string, ContactField>>;

export type RawRow = Record<string, string>;

export type RowValidationStatus = "valid" | "invalid" | "conflict";

export type RowValidationIssue = {
  code: string;
  field?: string;
  message: string;
};

export type MappedContactRow = {
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  tags: string[];
};

export type RowValidation = {
  index: number;
  raw: RawRow;
  mapped: MappedContactRow;
  status: RowValidationStatus;
  issues: RowValidationIssue[];
};
