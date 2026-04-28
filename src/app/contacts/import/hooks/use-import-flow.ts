"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  createImportDraftAction,
  updateMappingAction,
  commitImportAction,
  discardImportAction,
} from "@/domains/imports/presentation/actions/import.actions";
import type {
  ImportPreviewDTO,
  ActionError,
} from "@/domains/imports/presentation/actions/import.types";
import type { ContactField, Mapping } from "../import-types";

export type ImportFlowState =
  | { step: "idle" }
  | { step: "preview"; current: ImportPreviewDTO }
  | { step: "committing"; current: ImportPreviewDTO }
  | { step: "committed" };

export type DropzoneError = ActionError | null;

export function useImportFlow(initial: ImportPreviewDTO | null) {
  const router = useRouter();

  const [state, setState] = useState<ImportFlowState>(
    initial ? { step: "preview", current: initial } : { step: "idle" },
  );

  // Ref para leitura síncrona do estado (evita closures stale no debounce)
  const stateRef = useRef<ImportFlowState>(
    initial ? { step: "preview", current: initial } : { step: "idle" },
  );

  function setStateSynced(next: ImportFlowState): void {
    stateRef.current = next;
    setState(next);
  }

  const [dropzoneError, setDropzoneError] = useState<DropzoneError>(null);
  const [globalError, setGlobalError] = useState<ActionError | null>(null);
  const [isPending, startTransition] = useTransition();

  // Debounce ref para updateMapping
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cópia local do mapping para accumular mudanças antes de enviar
  // (permite debounce sem perder outros campos já mapeados)
  const localMappingRef = useRef<Mapping>(
    initial ? { ...initial.draft.mapping } : {},
  );

  function clearErrors(): void {
    setDropzoneError(null);
    setGlobalError(null);
  }

  // ─── Upload ───────────────────────────────────────────────────────────────

  function handleUpload(file: File): void {
    clearErrors();
    const formData = new FormData();
    formData.append("file", file);

    startTransition(async () => {
      const res = await createImportDraftAction(formData);
      if (!res.ok) {
        const dropzoneCodes = new Set([
          "IMPORT_FILE_TOO_LARGE",
          "IMPORT_INVALID_MIME",
          "IMPORT_INVALID_CSV",
        ]);
        if (dropzoneCodes.has(res.error.code)) {
          setDropzoneError(res.error);
        } else {
          setGlobalError(res.error);
        }
        return;
      }
      localMappingRef.current = { ...res.data.draft.mapping };
      setStateSynced({ step: "preview", current: res.data });
    });
  }

  // ─── Mapping com debounce ─────────────────────────────────────────────────

  function handleMappingChange(
    draftId: string,
    header: string,
    field: ContactField | null,
  ): void {
    // Atualiza o mapping local: null = ignorar coluna (remove do Mapping)
    if (field === null) {
      delete localMappingRef.current[header];
    } else {
      localMappingRef.current[header] = field;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      // Pega todos os headers do CSV para enviar um mapping completo à action
      const currentState = stateRef.current;
      if (currentState.step !== "preview") return;

      const allHeaders = Object.keys(currentState.current.draft.rawRows[0] ?? {});
      const mappingForAction: Record<string, ContactField | null> = {};
      for (const h of allHeaders) {
        mappingForAction[h] = localMappingRef.current[h] ?? null;
      }

      startTransition(async () => {
        const res = await updateMappingAction({ id: draftId, mapping: mappingForAction });
        if (!res.ok) {
          setGlobalError(res.error);
          return;
        }
        localMappingRef.current = { ...res.data.draft.mapping };
        setStateSynced({ step: "preview", current: res.data });
      });
    }, 300);
  }

  // ─── Commit ───────────────────────────────────────────────────────────────

  function handleCommit(draftId: string): void {
    clearErrors();

    const currentState = stateRef.current;
    if (currentState.step !== "preview") return;
    setStateSynced({ step: "committing", current: currentState.current });

    startTransition(async () => {
      const res = await commitImportAction({ id: draftId });
      if (!res.ok) {
        // Volta para preview preservando o draft atual
        const s = stateRef.current;
        if (s.step === "committing") {
          setStateSynced({ step: "preview", current: s.current });
        }
        setGlobalError(res.error);
        return;
      }

      const { insertedCount, droppedCount } = res.data;
      setStateSynced({ step: "committed" });

      const params = new URLSearchParams();
      params.set("imported", String(insertedCount));
      if (droppedCount > 0) {
        params.set("dropped", String(droppedCount));
      }
      router.push(`/contacts?${params.toString()}`);
    });
  }

  // ─── Discard ──────────────────────────────────────────────────────────────

  function handleDiscard(draftId: string): void {
    clearErrors();
    startTransition(async () => {
      const res = await discardImportAction({ id: draftId });
      if (!res.ok) {
        setGlobalError(res.error);
        return;
      }
      localMappingRef.current = {};
      setStateSynced({ step: "idle" });
    });
  }

  // ─── Restart (discard + volta ao idle) ───────────────────────────────────

  function handleRestart(draftId: string): void {
    handleDiscard(draftId);
  }

  // Cleanup do debounce ao desmontar
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const current =
    state.step === "preview" || state.step === "committing"
      ? state.current
      : null;

  const isCommitting = state.step === "committing";

  return {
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
    clearErrors,
  };
}
