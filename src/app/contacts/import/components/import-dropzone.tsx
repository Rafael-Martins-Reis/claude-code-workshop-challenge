"use client";

import { useRef, useState } from "react";

import type { ActionError } from "@/domains/imports/presentation/actions/import.types";

type Props = {
  onFile: (file: File) => void;
  error: ActionError | null;
  isPending: boolean;
};

export function ImportDropzone({ onFile, error, isPending }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>): void {
    const file = e.target.files?.[0];
    if (!file) return;
    onFile(file);
    // Reseta o input para permitir re-upload do mesmo arquivo
    e.target.value = "";
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>): void {
    e.preventDefault();
    setIsDragging(true);
  }

  function handleDragLeave(): void {
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>): void {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    onFile(file);
  }

  function handleClick(): void {
    inputRef.current?.click();
  }

  return (
    <div className="space-y-3">
      <div
        data-cy="import-dropzone"
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") handleClick();
        }}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        aria-label="Área de upload de CSV. Clique ou arraste um arquivo."
        className={`relative flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-amber-500/60 ${
          isDragging
            ? "border-amber-500 bg-amber-500/5"
            : "border-zinc-700 hover:border-zinc-600 bg-zinc-900/50"
        } ${isPending ? "opacity-60 pointer-events-none" : ""}`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv,application/vnd.ms-excel"
          onChange={handleFileChange}
          className="sr-only"
          data-cy="import-dropzone-input"
          tabIndex={-1}
          aria-hidden="true"
        />

        <svg
          xmlns="http://www.w3.org/2000/svg"
          className={`h-10 w-10 ${isDragging ? "text-amber-400" : "text-zinc-600"}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
          />
        </svg>

        <div>
          <p className="text-sm font-medium text-zinc-200">
            {isPending ? "Processando…" : "Arraste um CSV ou clique para selecionar"}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            Apenas arquivos .csv · Máximo 2 MB
          </p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          data-cy="import-error"
          data-error-code={error.code}
          className="rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          {error.message}
        </div>
      ) : null}
    </div>
  );
}
