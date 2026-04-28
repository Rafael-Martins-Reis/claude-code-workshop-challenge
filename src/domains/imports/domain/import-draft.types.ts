import "server-only";

export type DraftStatus = "PENDING" | "COMMITTED" | "DISCARDED";

/** header do CSV → valor da célula */
export type RawRow = Record<string, string>;

export type ContactField = "name" | "email" | "phone" | "company" | "tags";

/** chave = header do CSV; valor = campo de Contact ou undefined (ignorar) */
export type Mapping = Partial<Record<string, ContactField>>;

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
  /** posição 0-based no CSV original */
  index: number;
  raw: RawRow;
  mapped: MappedContactRow;
  status: RowValidationStatus;
  issues: RowValidationIssue[];
};

export type ImportDraftProps = {
  id: string;
  userId: string;
  status: DraftStatus;
  rawRows: RawRow[];
  mapping: Mapping;
  fileName: string;
  rowCount: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateImportDraftInput = {
  userId: string;
  rawRows: RawRow[];
  mapping: Mapping;
  fileName: string;
  rowCount: number;
  expiresAt?: Date;
};
