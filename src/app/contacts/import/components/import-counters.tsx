"use client";

type Counts = {
  total: number;
  valid: number;
  invalid: number;
  conflict: number;
};

type Props = {
  counts: Counts;
};

export function ImportCounters({ counts }: Props) {
  return (
    <div
      data-cy="import-counters"
      className="flex flex-wrap gap-3"
    >
      <CountBadge
        label="Total"
        value={counts.total}
        colorClass="text-zinc-300 border-zinc-700 bg-zinc-800/50"
      />
      <CountBadge
        label="Válidos"
        value={counts.valid}
        colorClass="text-emerald-300 border-emerald-500/30 bg-emerald-500/10"
        dataCy="import-counter-valid"
      />
      <CountBadge
        label="Inválidos"
        value={counts.invalid}
        colorClass="text-red-300 border-red-500/30 bg-red-500/10"
        dataCy="import-counter-invalid"
      />
      <CountBadge
        label="Conflitos"
        value={counts.conflict}
        colorClass="text-amber-300 border-amber-500/30 bg-amber-500/10"
        dataCy="import-counter-conflict"
      />
    </div>
  );
}

type CountBadgeProps = {
  label: string;
  value: number;
  colorClass: string;
  dataCy?: string;
};

function CountBadge({ label, value, colorClass, dataCy }: CountBadgeProps) {
  return (
    <div
      data-cy={dataCy}
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${colorClass}`}
    >
      <span className="font-semibold tabular-nums">{value}</span>
      <span className="text-xs opacity-80">{label}</span>
    </div>
  );
}
