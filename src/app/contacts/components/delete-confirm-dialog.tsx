"use client";

import { useEffect, useRef, useState } from "react";

import type { ContactProps } from "@/domains/contacts/domain/contact.types";
import { deleteContactAction } from "@/domains/contacts/presentation/actions/contact.actions";

type Props = {
  contact: ContactProps | null;
  onClose: () => void;
  onOptimisticDelete: (id: string) => void;
  onGlobalError?: (error: { code: string; message: string }) => void;
};

export function DeleteConfirmDialog({
  contact,
  onClose,
  onOptimisticDelete,
  onGlobalError,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (contact && !el.open) el.showModal();
    if (!contact && el.open) el.close();
  }, [contact]);

  async function handleConfirm(): Promise<void> {
    if (!contact) return;
    setSubmitting(true);

    onOptimisticDelete(contact.id);

    const res = await deleteContactAction({ id: contact.id });
    setSubmitting(false);

    if (!res.ok) {
      onGlobalError?.({ code: res.error.code, message: res.error.message });
      return;
    }
    onClose();
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      data-cy="contact-delete-confirm-dialog"
      className="rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-100 shadow-2xl w-full max-w-md"
    >
      <div className="px-6 pt-6 pb-5">
        <h2 className="text-xl font-semibold tracking-tight">Excluir contato?</h2>
        <p className="text-sm text-zinc-400 mt-2 leading-relaxed">
          {contact ? (
            <>
              <span className="text-zinc-200 font-medium">&ldquo;{contact.name}&rdquo;</span> será
              removido permanentemente. Essa ação não pode ser desfeita.
            </>
          ) : null}
        </p>
      </div>
      <footer className="px-6 py-4 border-t border-zinc-800/60 flex items-center justify-end gap-2 bg-zinc-900/40">
        <button
          type="button"
          onClick={onClose}
          className="rounded-md text-sm text-zinc-300 hover:text-white hover:bg-zinc-800 px-4 py-2 transition"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={submitting}
          data-cy="contact-delete-confirm-button"
          className="rounded-md bg-red-500 text-white font-medium px-4 py-2 text-sm hover:bg-red-400 transition disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {submitting ? "Excluindo…" : "Excluir"}
        </button>
      </footer>
    </dialog>
  );
}
