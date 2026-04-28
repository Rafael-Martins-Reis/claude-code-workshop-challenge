import "server-only";

import { ImportDraftStateError } from "./import-errors";
import type {
  CreateImportDraftInput,
  DraftStatus,
  ImportDraftProps,
  Mapping,
  RawRow,
} from "./import-draft.types";

const DRAFT_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

/**
 * ImportDraft aggregate root.
 * Mantém as linhas brutas do CSV, o mapeamento de colunas e o status do
 * processo de importação. Invariantes protegidas:
 *  - rawRows não pode ser vazio na criação.
 *  - expiresAt deve ser futuro na criação.
 *  - Transições de status permitidas: PENDING → COMMITTED | DISCARDED.
 *  - update() e markCommitted()/markDiscarded() só funcionam em PENDING.
 */
export class ImportDraft {
  private constructor(private props: ImportDraftProps) {}

  static create(
    input: CreateImportDraftInput & { id: string; now?: Date },
  ): ImportDraft {
    const now = input.now ?? new Date();
    const expiresAt = input.expiresAt ?? new Date(now.getTime() + DRAFT_TTL_MS);

    if (input.rawRows.length === 0) {
      throw new ImportDraftStateError(
        "O CSV deve conter ao menos uma linha de dados.",
      );
    }

    if (expiresAt <= now) {
      throw new ImportDraftStateError(
        "A data de expiração deve ser futura.",
      );
    }

    return new ImportDraft({
      id: input.id,
      userId: input.userId,
      status: "PENDING",
      rawRows: input.rawRows,
      mapping: input.mapping,
      fileName: input.fileName,
      rowCount: input.rowCount,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    });
  }

  static fromPersistence(props: ImportDraftProps): ImportDraft {
    return new ImportDraft({ ...props });
  }

  /** Atualiza o mapping — só permitido em PENDING. */
  update(input: { mapping: Mapping }): void {
    this.assertPending("update");
    this.props.mapping = input.mapping;
    this.props.updatedAt = new Date();
  }

  markCommitted(): void {
    this.assertPending("markCommitted");
    this.props.status = "COMMITTED";
    this.props.updatedAt = new Date();
  }

  markDiscarded(): void {
    this.assertPending("markDiscarded");
    this.props.status = "DISCARDED";
    this.props.updatedAt = new Date();
  }

  private assertPending(operation: string): void {
    if (this.props.status !== "PENDING") {
      throw new ImportDraftStateError(
        `Operação "${operation}" não permitida: draft está "${this.props.status}".`,
      );
    }
  }

  // ── Getters ─────────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }

  get userId(): string {
    return this.props.userId;
  }

  get status(): DraftStatus {
    return this.props.status;
  }

  get rawRows(): RawRow[] {
    return [...this.props.rawRows];
  }

  get mapping(): Mapping {
    return { ...this.props.mapping };
  }

  get fileName(): string {
    return this.props.fileName;
  }

  get rowCount(): number {
    return this.props.rowCount;
  }

  get expiresAt(): Date {
    return this.props.expiresAt;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  toJSON(): ImportDraftProps {
    return {
      ...this.props,
      rawRows: [...this.props.rawRows],
      mapping: { ...this.props.mapping },
    };
  }
}
