"use client";

import type { ImportPreviewDTO } from "@/domains/imports/presentation/actions/import.types";

import { useImportFlow } from "../hooks/use-import-flow";
import { ImportDropzone } from "./import-dropzone";
import { ImportCounters } from "./import-counters";
import { ImportPreviewTable } from "./import-preview-table";
import { ImportMappingForm } from "./import-mapping-form";

type Props = {
  initial: ImportPreviewDTO | null;
};

export function ImportFlowContainer({ initial }: Props) {
  const {
    state,
    current,
    isPending,
    isCommitting,
    dropzoneError,
    globalError,
    handleUpload,
    handleMappingChange,
    handleCommit,
    handleDiscard,
    handleRestart,
  } = useImportFlow(initial);

  // Verifica se o mapping tem pelo menos um campo "email" mapeado
  const hasEmailMapped = current
    ? Object.values(current.draft.mapping).includes("email")
    : false;

  // Todos os headers do CSV (a partir da primeira linha bruta)
  const allHeaders = current ? Object.keys(current.draft.rawRows[0] ?? {}) : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Importar contatos</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Faça upload de um CSV para importar contatos em lote.
          </p>
        </div>

        {current ? (
          <button
            type="button"
            onClick={() => handleRestart(current.draft.id)}
            disabled={isPending}
            data-cy="import-restart-button"
            className="rounded-md text-sm text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 px-4 py-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Importar novo CSV
          </button>
        ) : null}
      </div>

      {/* Toast de erro global */}
      {globalError ? (
        <div
          role="alert"
          data-cy="toast-error"
          data-error-code={globalError.code}
          className="fixed bottom-6 right-6 z-50 rounded-lg border border-red-500/40 bg-red-500/10 backdrop-blur px-4 py-3 text-sm text-red-200 shadow-xl max-w-md"
        >
          {globalError.message}
        </div>
      ) : null}

      {/* Fase: idle — dropzone */}
      {state.step === "idle" ? (
        <ImportDropzone
          onFile={handleUpload}
          error={dropzoneError}
          isPending={isPending}
        />
      ) : null}

      {/* Fase: preview ou committing */}
      {current ? (
        <div className="space-y-6">
          {/* Info do arquivo */}
          <div className="flex items-center gap-3 text-sm text-zinc-400">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4 text-zinc-500 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <span className="font-medium text-zinc-300">{current.draft.fileName}</span>
            <span className="text-zinc-600">·</span>
            <span>{current.draft.rowCount} {current.draft.rowCount === 1 ? "linha" : "linhas"}</span>
          </div>

          {/* Contadores */}
          <ImportCounters counts={current.counts} />

          {/* Mapping */}
          <ImportMappingForm
            headers={allHeaders}
            mapping={current.draft.mapping}
            onMappingChange={(header, field) =>
              handleMappingChange(current.draft.id, header, field)
            }
            isPending={isPending}
          />

          {/* Preview */}
          <div className="space-y-2">
            <h2 className="text-sm font-medium text-zinc-400 uppercase tracking-wider">
              Pré-visualização{" "}
              <span className="text-zinc-600 normal-case font-normal">
                (até 20 linhas)
              </span>
            </h2>
            <ImportPreviewTable
              rows={current.preview}
              mapping={current.draft.mapping}
            />
          </div>

          {/* Aviso de mapping incompleto */}
          {!hasEmailMapped ? (
            <div
              role="alert"
              data-cy="import-error"
              data-error-code="IMPORT_MAPPING_INCOMPLETE"
              className="rounded-md border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300"
            >
              Mapeie ao menos uma coluna para o campo <strong>Email</strong> antes de confirmar.
            </div>
          ) : null}

          {/* Ações */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-800/60">
            <button
              type="button"
              onClick={() => handleDiscard(current.draft.id)}
              disabled={isPending}
              data-cy="import-discard-button"
              className="rounded-md text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 px-4 py-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isPending && isCommitting ? "Descartando…" : "Descartar"}
            </button>

            <button
              type="button"
              onClick={() => handleCommit(current.draft.id)}
              disabled={isPending || !hasEmailMapped}
              data-cy="import-commit-button"
              className="rounded-md bg-amber-500 text-zinc-950 font-medium px-6 py-2 text-sm hover:bg-amber-400 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isCommitting ? "Importando…" : `Confirmar importação (${current.counts.valid} válidos)`}
            </button>
          </div>
        </div>
      ) : null}

      {/* Estado de loading inicial (upload em andamento sem draft ainda) */}
      {state.step === "idle" && isPending ? (
        <p className="text-xs text-zinc-500">Processando arquivo…</p>
      ) : null}
    </div>
  );
}
