"use client";

import { useEffect, useState } from "react";

type Props = {
  imported: number | null;
  dropped: number | null;
};

/**
 * Banner transitório de sucesso pós-import.
 *
 * Lê os valores via props (vindos do searchParam no Server Component) UMA vez,
 * congela em state local e limpa `?imported=N&dropped=M` da URL via
 * `window.history.replaceState` no mount. Usar replaceState (em vez de
 * `router.replace`) é proposital: ele atualiza só a URL no browser sem
 * disparar uma nova render do RSC, então este componente não desmonta e o
 * banner permanece visível para o usuário até ele navegar. Resultado:
 *   - Reload da página → searchParam já não existe → banner não renderiza.
 *   - URL compartilhada (`/contacts?imported=3`) → quem abre vê o banner uma
 *     vez e a URL é normalizada; reload já não mostra mais.
 */
export function ImportSuccessBanner({ imported, dropped }: Props) {
  // Snapshot do valor inicial — o useState NÃO reinicializa após o
  // replaceState, então o banner persiste visível durante a sessão atual.
  const [snapshot] = useState(() =>
    imported !== null ? { imported, dropped } : null,
  );

  useEffect(() => {
    if (imported !== null || dropped !== null) {
      window.history.replaceState(null, "", "/contacts");
    }
    // Roda apenas no mount — props são lidas só na inicialização do snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!snapshot) return null;

  return (
    <div
      role="status"
      data-cy="import-success-banner"
      className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
    >
      {snapshot.imported === 0
        ? "Nenhum contato importado."
        : `${snapshot.imported} ${snapshot.imported === 1 ? "contato importado" : "contatos importados"} com sucesso.`}
      {snapshot.dropped !== null && snapshot.dropped > 0 ? (
        <span className="ml-2 text-emerald-400/70">
          ({snapshot.dropped} {snapshot.dropped === 1 ? "linha ignorada" : "linhas ignoradas"} por erro ou conflito)
        </span>
      ) : null}
    </div>
  );
}
