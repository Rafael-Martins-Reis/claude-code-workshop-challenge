"use client";

import type { Mapping, ContactField } from "../import-types";

type Props = {
  headers: string[];
  mapping: Mapping;
  onMappingChange: (header: string, field: ContactField | null) => void;
  isPending: boolean;
};

const CONTACT_FIELDS: { value: ContactField; label: string }[] = [
  { value: "name", label: "Nome" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Telefone" },
  { value: "company", label: "Empresa" },
  { value: "tags", label: "Tags" },
];

export function ImportMappingForm({ headers, mapping, onMappingChange, isPending }: Props) {
  if (headers.length === 0) return null;

  function handleChange(header: string, value: string): void {
    if (value === "") {
      onMappingChange(header, null);
    } else {
      onMappingChange(header, value as ContactField);
    }
  }

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-800/60">
        <h3 className="text-sm font-medium text-zinc-200">
          Mapeamento de colunas
        </h3>
        <p className="text-xs text-zinc-500 mt-0.5">
          Associe cada coluna do CSV ao campo correspondente. A coluna{" "}
          <span className="text-amber-400">Email</span> é obrigatória para o commit.
        </p>
      </div>

      <div className="divide-y divide-zinc-800/40">
        {headers.map((header) => {
          const currentValue = mapping[header] ?? "";
          return (
            <div
              key={header}
              data-cy="import-mapping-row"
              className="flex items-center gap-4 px-4 py-3"
            >
              <div className="flex-1 min-w-0">
                <span className="text-sm text-zinc-300 font-mono truncate block">
                  {header}
                </span>
              </div>

              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4 text-zinc-600 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>

              <div className="flex-1 min-w-0">
                <label className="sr-only" htmlFor={`mapping-${header}`}>
                  Mapear coluna {header}
                </label>
                <select
                  id={`mapping-${header}`}
                  value={currentValue}
                  onChange={(e) => handleChange(header, e.target.value)}
                  disabled={isPending}
                  data-cy={`import-mapping-select-${header}`}
                  className="w-full rounded-md bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/60 focus:border-amber-500/60 disabled:opacity-60 disabled:cursor-not-allowed transition"
                >
                  <option value="">— Ignorar coluna —</option>
                  {CONTACT_FIELDS.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
