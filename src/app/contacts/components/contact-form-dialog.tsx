"use client";

import { useEffect, useRef, useState } from "react";

import type { ContactProps } from "@/domains/contacts/domain/contact.types";
import {
  createContactAction,
  updateContactAction,
} from "@/domains/contacts/presentation/actions/contact.actions";

type Props = {
  open: boolean;
  editing: ContactProps | null;
  onClose: () => void;
  onOptimisticCreate: (c: ContactProps) => void;
  onOptimisticUpdate: (c: ContactProps) => void;
};

type FieldError = { field: string; code: string; message: string } | null;

type FormState = {
  name: string;
  email: string;
  phone: string;
  company: string;
  tagsInput: string;
};

const emptyForm: FormState = {
  name: "",
  email: "",
  phone: "",
  company: "",
  tagsInput: "",
};

function parseTags(input: string): string[] {
  return input
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export function ContactFormDialog({
  open,
  editing,
  onClose,
  onOptimisticCreate,
  onOptimisticUpdate,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [fieldError, setFieldError] = useState<FieldError>(null);
  const [submitting, setSubmitting] = useState(false);

  const FIELD_ERROR_CODES = new Set([
    "VALIDATION_ERROR",
    "INVALID_EMAIL",
    "CONTACT_VALIDATION_ERROR",
    "NAME_TOO_SHORT",
    "NAME_TOO_LONG",
  ]);
  // business errors que queremos mostrar como toast, não inline no campo
  // (EMAIL_ALREADY_USED é intencional aqui: assertion assertToastError)

  const [globalError, setGlobalError] = useState<{ code: string; message: string } | null>(null);

  function handleActionError(error: { code: string; message: string; field?: string }): void {
    if (error.field && FIELD_ERROR_CODES.has(error.code)) {
      setFieldError({ field: error.field, code: error.code, message: error.message });
      return;
    }
    setGlobalError({ code: error.code, message: error.message });
  }

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  // Sincroniza estado interno do form com a prop externa `open`/`editing`
  // ao reabrir o dialog — caso legítimo de "sync external state into React"
  // descrito na docs do React 19. Reescrever via `key` exigiria mexer no
  // parent (fora de escopo deste PR de imports).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!open) return;
    setFieldError(null);
    setGlobalError(null);
    setForm(
      editing
        ? {
            name: editing.name,
            email: editing.email ?? "",
            phone: editing.phone ?? "",
            company: editing.company ?? "",
            tagsInput: editing.tags.join(", "),
          }
        : emptyForm,
    );
  }, [open, editing]);
  /* eslint-enable react-hooks/set-state-in-effect */

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setSubmitting(true);
    setFieldError(null);
    setGlobalError(null);

    const payload = {
      name: form.name.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      company: form.company.trim() || null,
      tags: parseTags(form.tagsInput),
    };

    try {
      if (editing) {
        const optimistic: ContactProps = {
          ...editing,
          name: payload.name,
          email: payload.email,
          phone: payload.phone,
          company: payload.company,
          tags: payload.tags,
          updatedAt: new Date(),
        };
        onOptimisticUpdate(optimistic);

        const res = await updateContactAction({ id: editing.id, ...payload });
        if (!res.ok) {
          handleActionError(res.error);
          setSubmitting(false);
          return;
        }
        onOptimisticUpdate(res.data);
      } else {
        const res = await createContactAction(payload);
        if (!res.ok) {
          handleActionError(res.error);
          setSubmitting(false);
          return;
        }
        onOptimisticCreate(res.data);
      }

      setSubmitting(false);
      onClose();
    } catch (err) {
      console.error(err);
      setGlobalError({ code: "INTERNAL_ERROR", message: "Erro inesperado." });
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      data-cy="contact-form-dialog"
      className="rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-100 shadow-2xl w-full max-w-lg"
    >
      <form onSubmit={handleSubmit} noValidate>
        <header className="px-6 pt-6 pb-4 border-b border-zinc-800/60">
          <h2 className="text-xl font-semibold tracking-tight">
            {editing ? "Editar contato" : "Novo contato"}
          </h2>
          <p className="text-sm text-zinc-500 mt-1">
            {editing
              ? "Atualize os dados do contato abaixo."
              : "Preencha os dados. Apenas o nome é obrigatório."}
          </p>
        </header>

        <div className="px-6 py-5 space-y-4">
          <Field
            name="name"
            label="Nome"
            value={form.name}
            onChange={(v) => setForm((f) => ({ ...f, name: v }))}
            required
            placeholder="João Silva"
            error={fieldError?.field === "name" ? fieldError : null}
          />
          <Field
            name="email"
            label="Email"
            value={form.email}
            onChange={(v) => setForm((f) => ({ ...f, email: v }))}
            placeholder="joao@empresa.com"
            error={fieldError?.field === "email" ? fieldError : null}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field
              name="phone"
              label="Telefone"
              value={form.phone}
              onChange={(v) => setForm((f) => ({ ...f, phone: v }))}
              placeholder="(11) 98765-4321"
              error={fieldError?.field === "phone" ? fieldError : null}
            />
            <Field
              name="company"
              label="Empresa"
              value={form.company}
              onChange={(v) => setForm((f) => ({ ...f, company: v }))}
              placeholder="Acme Corp"
              error={fieldError?.field === "company" ? fieldError : null}
            />
          </div>
          <Field
            name="tags"
            label="Tags"
            hint="Separe por vírgula"
            value={form.tagsInput}
            onChange={(v) => setForm((f) => ({ ...f, tagsInput: v }))}
            placeholder="cliente, premium"
            error={fieldError?.field === "tags" ? fieldError : null}
          />

          {globalError ? (
            <div
              role="alert"
              data-cy="toast-error"
              data-error-code={globalError.code}
              className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
            >
              {globalError.message}
            </div>
          ) : null}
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
            type="submit"
            disabled={submitting}
            data-cy="contact-form-submit"
            className="rounded-md bg-amber-500 text-zinc-950 font-medium px-4 py-2 text-sm hover:bg-amber-400 transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting ? "Salvando…" : editing ? "Salvar alterações" : "Criar contato"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

type FieldProps = {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  error?: { code: string; message: string } | null;
};

function Field({
  name,
  label,
  value,
  onChange,
  type,
  required,
  placeholder,
  hint,
  error,
}: FieldProps) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-baseline justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
          {label}
          {required ? <span className="text-amber-400 ml-0.5">*</span> : null}
        </span>
        {hint ? <span className="text-[10px] text-zinc-600">{hint}</span> : null}
      </span>
      <input
        type={type ?? "text"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        placeholder={placeholder}
        data-cy={`contact-form-${name}`}
        aria-invalid={error ? true : undefined}
        className={`w-full rounded-md bg-zinc-950 border px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 transition ${
          error
            ? "border-red-500/60 focus:border-red-500/60 focus:ring-red-500/20"
            : "border-zinc-800 focus:border-amber-500/60 focus:ring-amber-500/20"
        }`}
      />
      {error ? (
        <span
          role="alert"
          data-cy={`contact-form-error-${name}`}
          data-error-code={error.code}
          className="block text-xs text-red-400 mt-1"
        >
          {error.message}
        </span>
      ) : null}
    </label>
  );
}
