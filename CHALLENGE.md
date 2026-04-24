# CHALLENGE — Import de CSV com dry-run

Spec completa do desafio final do **Workshop Claude Code na Prática**. Este documento é pensado para ser colado no **Plan Mode** do Claude Code — leia inteiro antes de começar.

---

## Feature

O usuário autenticado acessa `/contacts/import`, arrasta um CSV de contatos (até 2MB) e cai numa tela de **dry-run**: o servidor parseia o arquivo, persiste um `ImportDraft` com as linhas brutas + mapeamento de colunas autodetectado, e devolve uma preview de 20 linhas com contadores (válidas / inválidas / conflitantes com contatos existentes). O usuário ajusta o mapeamento de colunas (ex.: coluna `"E-mail"` → campo `email`), revisa a preview atualizada, e confirma. O commit real roda em uma única transação Prisma: insere os contatos válidos, marca o draft como `COMMITTED`, e redireciona para `/contacts` com toast de "N contatos importados".

Se o usuário abandonar, o draft expira em 24h (cleanup é fora de escopo — só `expiresAt` gravado).

---

## Requisitos funcionais

1. Upload de CSV com limite de **2MB**, MIME `text/csv` ou `application/vnd.ms-excel`.
2. **Parse server-side** (nada no cliente) — biblioteca a critério (csv-parse é ok, ou parser manual determinístico).
3. Entidade `ImportDraft` com `rawRows: Json`, `mapping: Json`, `status: 'PENDING' | 'COMMITTED' | 'DISCARDED'`, `expiresAt: DateTime`, `userId`, `createdAt`, `updatedAt`.
4. **Dry-run** retorna preview das **primeiras 20 linhas** com flag por linha: `valid | invalid | conflict`.
5. **Contadores agregados** no topo da preview: total válidas, inválidas, conflitantes (email já existe em `Contact` do mesmo `userId`).
6. **UI de mapping** com autodetecção pela linha de header (normaliza, aceita variações como `"E-mail"`, `"email"`, `"Email"`).
7. **Commit** roda em **transação Prisma única** (`prisma.$transaction`): insere `Contact`s válidos, atualiza `ImportDraft.status` para `COMMITTED`. Falha parcial → rollback total.
8. Após commit, **redirect** para `/contacts` com toast `"N contatos importados"`.

---

## Requisitos não-funcionais

- **Migration** idempotente com **índice composto** `(userId, status, expiresAt)` em `ImportDraft` para que a query de "meu draft pendente vigente" seja O(log n).
- **Validação com Zod** em toda borda (Server Action e API de upload, se houver).
- **E2E Cypress** cobrindo caminho feliz + 2 falhas (arquivo inválido > 2MB ou não-CSV; commit com email duplicado no próprio CSV).
- Tipos estritos (`strict: true`), zero `any`.
- **Autenticação obrigatória** — `auth()` no topo de toda Server Action.
- Erros tipados com `code` estável (`IMPORT_FILE_TOO_LARGE`, `IMPORT_INVALID_MIME`, `IMPORT_DRAFT_EXPIRED`, `IMPORT_DRAFT_NOT_FOUND`, `IMPORT_MAPPING_INCOMPLETE`).

---

## Não está no escopo

- Cron job de expiração de drafts (só grave `expiresAt`; expurgo fica pra outro ticket).
- Processamento em queue/worker (síncrono serve).
- Preview de mais de 20 linhas (paginar, infinite scroll, etc).
- Undo de import após commit.
- Export de CSV.
- Detecção de charset não-UTF-8.

---

## Estrutura sugerida

Siga o mesmo padrão de `src/domains/contacts/`. Árvore esperada:

```
src/domains/imports/
├── domain/
│   ├── import-draft.entity.ts          # ImportDraft + invariantes
│   ├── import-draft.types.ts           # DraftStatus, RawRow, Mapping, RowValidation
│   ├── import-errors.ts                # ImportError + codes
│   └── index.ts
├── application/
│   ├── ports/
│   │   └── import-draft.repository.ts  # IImportDraftRepository
│   ├── use-cases/
│   │   ├── create-import-draft.use-case.ts   # parse + grava draft
│   │   ├── update-mapping.use-case.ts        # atualiza mapping do draft
│   │   ├── preview-import.use-case.ts        # gera preview + contadores
│   │   ├── commit-import.use-case.ts         # transação: insere contacts + marca COMMITTED
│   │   └── discard-import.use-case.ts
│   ├── dto/
│   │   └── import.dto.ts               # schemas Zod
│   ├── services/
│   │   └── csv-parser.service.ts       # parse determinístico
│   │   └── column-autodetect.service.ts
│   └── index.ts
├── infrastructure/
│   ├── prisma-import-draft.repository.ts
│   ├── mappers/
│   │   └── import-draft.mapper.ts
│   └── index.ts
└── presentation/
    ├── actions/
    │   └── import.actions.ts           # createDraft, updateMapping, commit, discard
    ├── components/
    │   ├── ImportDropzone.tsx
    │   ├── ImportMappingForm.tsx
    │   ├── ImportPreviewTable.tsx
    │   └── ImportCounters.tsx
    ├── containers/
    │   └── ImportFlowContainer.tsx
    └── hooks/
        └── use-import-flow.ts
```

Migration:

```
prisma/migrations/<timestamp>_add_import_draft/migration.sql
```

---

## Regras de engajamento (Fase 2 do workshop)

Esta feature existe para você **praticar as técnicas da Fase 2**. Não atalhe:

1. **Plan Mode primeiro** — cole esta spec inteira no Plan Mode (Shift+Tab até aparecer `plan mode`). Gere o plano antes de qualquer edit.
2. **Delegue domínio ao subagent** `backend-ddd-specialist` (`.claude/agents/backend-ddd-specialist.md`). Ele já sabe ler `ai/structure.md` antes.
3. **Delegue E2E ao subagent** `project-e2e-designer`. Ele gera `cypress/e2e/imports-flow.cy.ts` seguindo `ai/how-to-create-an-e2e.md`.
4. **Auto mode** (Shift+Tab 2x) só depois do plano aprovado e com os hooks de typecheck ativos (`.claude/settings.json`).
5. **Nunca use `--dangerously-skip-permissions`** na branch `main`. Em worktree isolada, combinado.
6. Use a skill `/review` antes de abrir PR e `/commit` para gerar a mensagem.
7. Consulte `CLAUDE.md` + `ai/structure.md` se o agente começar a divergir do padrão.

---

## Critério de aceite

Done = todos os itens abaixo verdadeiros:

- [ ] `npm run build` passa (typecheck 100% verde, zero `any`, zero `@ts-ignore`).
- [ ] `npm run lint` passa.
- [ ] `npm run db:reset` aplica todas as migrations (incluindo a nova) sem erro, e `db:seed` roda na sequência.
- [ ] Migration aplica duas vezes seguidas via `migrate dev` sem erro (idempotente).
- [ ] Índice composto `(userId, status, expiresAt)` visível em `\d import_draft` no psql.
- [ ] E2E `cypress/e2e/imports-flow.cy.ts` cobre **feliz + 2 falhas** e passa 3x seguidas sem flake (`npm run e2e`).
- [ ] Commit de import é **atômico**: provado no E2E forçando uma falha no meio (email duplicado dentro do CSV) e verificando que **nenhum** contact do batch foi persistido e que o draft continuou `PENDING`.
- [ ] Server Actions autenticadas (teste: chamar sem sessão retorna `{ ok: false, error: { code: 'UNAUTHORIZED' } }`).
- [ ] Erros tipados com `code` estável consumidos pela UI (nada de `toast(error.message)` sem branch por `code`).
- [ ] Nenhum import de `@prisma/client` em `src/domains/imports/domain/` ou `application/` (grep tem que voltar vazio).
- [ ] README / CHALLENGE não modificados (esta spec é imutável).

---

## Dica final

Se travar, volte ao Plan Mode e reescreva o plano. Travou de novo? Abra `src/domains/contacts/` e copie literalmente a estrutura — depois mude nomes. O padrão já resolve 80% do problema.
