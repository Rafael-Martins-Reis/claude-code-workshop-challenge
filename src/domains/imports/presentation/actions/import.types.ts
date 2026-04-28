// Tipos públicos das Server Actions de imports.
// Vivem fora do arquivo `import.actions.ts` porque Next 16 só permite
// async functions exportadas em arquivos com "use server".

import type {
  ImportDraftProps,
  RowValidation,
} from "@/domains/imports/domain/import-draft.types";

export type ActionError = {
  code: string;
  message: string;
  field?: string;
};

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError };

export type ImportDraftDTO = ImportDraftProps;

export type ImportPreviewDTO = {
  draft: ImportDraftDTO;
  preview: RowValidation[];
  counts: {
    total: number;
    valid: number;
    invalid: number;
    conflict: number;
  };
};
