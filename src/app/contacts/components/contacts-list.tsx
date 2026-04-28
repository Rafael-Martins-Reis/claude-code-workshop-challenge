"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";

import type { ContactProps } from "@/domains/contacts/domain/contact.types";
import { searchContactsAction } from "@/domains/contacts/presentation/actions/contact.actions";

import { ContactFormDialog } from "./contact-form-dialog";
import { DeleteConfirmDialog } from "./delete-confirm-dialog";

type Props = {
  initialContacts: ContactProps[];
};

export function ContactsList({ initialContacts }: Props) {
  const [contacts, setContacts] = useState<ContactProps[]>(initialContacts);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContactProps | null>(null);
  const [deleting, setDeleting] = useState<ContactProps | null>(null);
  const [toastError, setToastError] = useState<{ code: string; message: string } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function pushToastError(error: { code: string; message: string }): void {
    setToastError(error);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastError(null), 5000);
  }

  const allTags = useMemo(() => {
    const s = new Set<string>();
    for (const c of contacts) for (const t of c.tags) s.add(t);
    return Array.from(s).sort();
  }, [contacts]);

  // Debounced search + tag fetch.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      startTransition(async () => {
        const res = await searchContactsAction({
          search: search || undefined,
          tag: tag ?? undefined,
        });
        if (res.ok) setContacts(res.data);
      });
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [search, tag]);

  function handleOpenCreate(): void {
    setEditing(null);
    setFormOpen(true);
  }

  function handleEdit(c: ContactProps): void {
    setEditing(c);
    setFormOpen(true);
  }

  function handleOptimisticCreate(c: ContactProps): void {
    setContacts((prev) => [c, ...prev]);
  }

  function handleOptimisticUpdate(c: ContactProps): void {
    setContacts((prev) => prev.map((x) => (x.id === c.id ? c : x)));
  }

  function handleOptimisticDelete(id: string): void {
    setContacts((prev) => prev.filter((x) => x.id !== id));
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Contatos</h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            {contacts.length} {contacts.length === 1 ? "contato" : "contatos"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/contacts/import"
            data-cy="contacts-import-link"
            className="rounded-md border border-zinc-800 text-zinc-100 font-medium px-4 py-2 text-sm hover:bg-zinc-900 transition"
          >
            Importar CSV
          </Link>
          <button
            type="button"
            onClick={handleOpenCreate}
            data-cy="contacts-create-button"
            className="rounded-md bg-amber-500 text-zinc-950 font-medium px-4 py-2 text-sm hover:bg-amber-400 transition shadow-sm"
          >
            Novo contato
          </button>
        </div>
      </div>

      <div className="space-y-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, email ou empresa..."
          className="w-full rounded-md bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/60"
        />

        {allTags.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTag(null)}
              className={
                "rounded-full px-3 py-1 text-xs border transition " +
                (tag === null
                  ? "bg-amber-500 text-zinc-950 border-amber-500"
                  : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700")
              }
            >
              Todas
            </button>
            {allTags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTag(t === tag ? null : t)}
                className={
                  "rounded-full px-3 py-1 text-xs border transition " +
                  (tag === t
                    ? "bg-amber-500 text-zinc-950 border-amber-500"
                    : "bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700")
                }
              >
                #{t}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {isPending ? (
        <p className="text-xs text-zinc-500">Atualizando…</p>
      ) : null}

      {contacts.length === 0 ? (
        <div
          data-cy="contacts-empty-state"
          className="rounded-md border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500"
        >
          Nenhum contato encontrado.
        </div>
      ) : (
        <ul data-cy="contacts-list" className="grid gap-3 sm:grid-cols-2">
          {contacts.map((c) => (
            <li
              key={c.id}
              data-cy="contact-row"
              className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{c.name}</p>
                  {c.company ? (
                    <p className="text-xs text-zinc-500">{c.company}</p>
                  ) : null}
                </div>
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleEdit(c)}
                    data-cy="contact-edit-button"
                    className="text-zinc-400 hover:text-amber-400"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(c)}
                    data-cy="contact-delete-button"
                    className="text-zinc-400 hover:text-red-400"
                  >
                    Excluir
                  </button>
                </div>
              </div>
              <dl className="text-xs text-zinc-400 space-y-0.5">
                {c.email ? (
                  <div className="flex gap-2">
                    <dt className="text-zinc-600">Email</dt>
                    <dd>{c.email}</dd>
                  </div>
                ) : null}
                {c.phone ? (
                  <div className="flex gap-2">
                    <dt className="text-zinc-600">Tel</dt>
                    <dd>{c.phone}</dd>
                  </div>
                ) : null}
              </dl>
              {c.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {c.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-zinc-800 text-zinc-300 text-[10px] px-2 py-0.5"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {toastError ? (
        <div
          role="alert"
          data-cy="toast-error"
          data-error-code={toastError.code}
          className="fixed bottom-6 right-6 z-50 rounded-lg border border-red-500/40 bg-red-500/10 backdrop-blur px-4 py-3 text-sm text-red-200 shadow-xl max-w-md"
        >
          {toastError.message}
        </div>
      ) : null}

      <ContactFormDialog
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
        onOptimisticCreate={handleOptimisticCreate}
        onOptimisticUpdate={handleOptimisticUpdate}
      />

      <DeleteConfirmDialog
        contact={deleting}
        onClose={() => setDeleting(null)}
        onOptimisticDelete={handleOptimisticDelete}
        onGlobalError={pushToastError}
      />
    </div>
  );
}
