"use client";

import type { RowValidation, Mapping } from "../import-types";

type Props = {
  rows: RowValidation[];
  mapping: Mapping;
};

const STATUS_CLASSES: Record<string, string> = {
  valid: "bg-emerald-500/5",
  invalid: "bg-red-500/5",
  conflict: "bg-amber-500/5",
};

const STATUS_BADGE_CLASSES: Record<string, string> = {
  valid: "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
  invalid: "text-red-400 border-red-500/30 bg-red-500/10",
  conflict: "text-amber-400 border-amber-500/30 bg-amber-500/10",
};

const STATUS_LABELS: Record<string, string> = {
  valid: "válido",
  invalid: "inválido",
  conflict: "conflito",
};

export function ImportPreviewTable({ rows, mapping }: Props) {
  if (rows.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-500">
        Nenhuma linha para pré-visualizar.
      </div>
    );
  }

  // Extrai os headers a partir das chaves da primeira linha bruta
  const headers = Object.keys(rows[0]?.raw ?? {});

  // Filtra apenas os headers que estão mapeados para exibição na tabela
  const mappedHeaders = headers.filter((h) => h in mapping);

  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-800" data-cy="import-preview-table">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-zinc-800 bg-zinc-900/80">
            <th className="px-3 py-2.5 text-left font-medium text-zinc-500 uppercase tracking-wider">
              #
            </th>
            {mappedHeaders.map((h) => (
              <th
                key={h}
                className="px-3 py-2.5 text-left font-medium text-zinc-500 uppercase tracking-wider"
              >
                {h}
                <span className="ml-1 text-amber-500/60">
                  → {mapping[h]}
                </span>
              </th>
            ))}
            <th className="px-3 py-2.5 text-left font-medium text-zinc-500 uppercase tracking-wider">
              Status
            </th>
            <th className="px-3 py-2.5 text-left font-medium text-zinc-500 uppercase tracking-wider">
              Problemas
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800/60">
          {rows.map((row) => (
            <tr
              key={row.index}
              data-cy="import-preview-row"
              data-row-status={row.status}
              className={`transition ${STATUS_CLASSES[row.status] ?? ""}`}
            >
              <td className="px-3 py-2 text-zinc-500 tabular-nums">
                {row.index + 1}
              </td>
              {mappedHeaders.map((h) => (
                <td key={h} className="px-3 py-2 text-zinc-300 max-w-[160px] truncate">
                  {row.raw[h] ?? "—"}
                </td>
              ))}
              <td className="px-3 py-2 whitespace-nowrap">
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_BADGE_CLASSES[row.status] ?? ""}`}
                >
                  {STATUS_LABELS[row.status] ?? row.status}
                </span>
              </td>
              <td className="px-3 py-2 text-zinc-500">
                {row.issues.length > 0 ? (
                  <ul className="space-y-0.5">
                    {row.issues.map((issue, i) => (
                      <li key={i} className="text-red-400">
                        {issue.field ? (
                          <span className="text-red-500/70 mr-1">[{issue.field}]</span>
                        ) : null}
                        {issue.message}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-zinc-700">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
