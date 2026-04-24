# CLAUDE.md

Este arquivo é lido pelo Claude Code no início de cada sessão. É o contrato mínimo de comportamento para este repositório.

## Project

Repositório-template do **Workshop Claude Code na Prática** (TWT Info). O aluno clona este repo, sobe o ambiente local (Docker Postgres + Next dev) e implementa, como desafio final, a feature **Import de CSV com dry-run** usando exclusivamente as técnicas da **Fase 2** do workshop: Spec-Driven Development, Context Engineering, Subagents, Hooks, Skills e Auto Mode. O desafio completo está em `CHALLENGE.md` na raiz.

Stack: **Next.js 16** (App Router, Server Actions, React 19), **Prisma 6** + **Postgres** via Docker Compose, **NextAuth v5** (beta) para autenticação, **Tailwind v4** com PostCSS, **Zod 3** para validação na borda, **Cypress** para E2E. O repositório já vem com um CRUD de contatos (`src/domains/contacts/`) implementado no padrão DDD deste projeto — ele serve de **referência viva**: toda nova feature deve replicar a sua estrutura.

## Commands

```bash
# Dev loop
npm run dev              # Next dev em http://localhost:7003
npm run build            # build de produção (equivale a typecheck completo)
npm run lint             # ESLint flat config (next/core-web-vitals + typescript)
npm run start            # start de produção

# Banco (Postgres via docker compose)
npm run db:up            # sobe o Postgres
npm run db:down          # derruba
npm run db:migrate       # prisma migrate dev
npm run db:seed          # tsx prisma/seed.ts
npm run db:reset         # prisma migrate reset --force (recria + seed)
npm run db:studio        # Prisma Studio

# E2E (Cypress)
npm run cypress:open     # UI interativa
npm run cypress:run      # headless
npm run e2e              # start-server-and-test: sobe dev + roda Cypress + derruba
```

## Architecture

DDD adaptado em **quatro camadas por domínio**, sob `src/domains/<feat>/`:

```
domain/          Entidades, Value Objects, erros tipados. TS puro, zero framework.
application/     Ports (interfaces), Use Cases, DTOs Zod, serviços de aplicação.
infrastructure/  Adapters: repositórios Prisma, mappers, clients externos.
presentation/    Server Actions, containers, componentes RSC/client, hooks.
```

**Regra de dependência:** `domain ← application ← infrastructure`; `presentation` depende de `application` (e tipos de `domain`), **nunca** de `infrastructure`.

## Key patterns

- **Ports & Adapters** — `application/ports/<entity>.repository.ts` define a interface; `infrastructure/prisma-<entity>.repository.ts` implementa. Use case recebe a port por construtor; a Server Action monta o adapter.
- **Server Actions autenticadas** — toda Server Action começa com `const session = await auth()` (NextAuth v5). Sem sessão → `{ ok: false, error: { code: 'UNAUTHORIZED' } }`. Sem exceção.
- **Zod apenas na borda** — schemas Zod vivem em `application/dto/` ou na própria Server Action. Use cases recebem o tipo TS já validado. Domínio nunca toca Zod.
- **Erros tipados com `code` estável** — use classes tipo `ContactError('CONTACT_NOT_FOUND')`. A UI ramifica por `code`, nunca por `message`. `message` é i18n, `code` é contrato.
- **Retorno padrão de Server Action** — `{ ok: true, data } | { ok: false, error: { code, message } }`. Nunca lance `throw` cruzando a fronteira; nunca devolva entidade nua.

## AI instruction files

Antes de tocar em qualquer coisa estrutural, leia:

- `ai/server-structure.md` — regras invioláveis de `domain/`, `application/`, `infrastructure/`: entidades, use cases, ports, Server Actions, Prisma, erros tipados. Fonte única de verdade da camada de servidor.
- `ai/client-structure.md` — regras invioláveis de `presentation/` e `src/app/`: pages Server Components, containers client, componentes dumb, hooks, forms com `useTransition`, modais com `<dialog>`, Tailwind v4.
- `ai/how-to-create-an-e2e.md` — workflow obrigatório de E2E Cypress (helpers em `actions/`/`assertions/`/`api/`, login programático, seed via `cy.task`, assertions descritivas).

Se seu trabalho toca servidor, cliente ou E2E, esses arquivos vencem qualquer outra instrução anterior.

## Subagents

O repo tem 3 subagents pré-configurados em `.claude/agents/`:

- `backend-ddd-specialist` — projeta `domain/`/`application/`/`infrastructure/` lendo `ai/server-structure.md`. Use quando criar/alterar entidade, use case, repository, Server Action, migration.
- `frontend-ddd-specialist` — projeta `presentation/` e `src/app/` lendo `ai/client-structure.md`. Use quando criar/alterar page, container, componente, form, modal.
- `project-e2e-designer` — escreve uma spec Cypress por invocação lendo `ai/how-to-create-an-e2e.md` e os helpers existentes. Use quando a feature estiver funcionando e precisar de E2E.

Skill `.claude/skills/commit/` monta a mensagem de commit no padrão do time.

## Tone

Aja como dev sênior. Zero explicação infantil, zero "o que você vai aprender", zero emoji decorativo. **Reutilize o padrão existente de `src/domains/contacts/` antes de criar estrutura nova** — se o contacts resolve o problema de um jeito, o novo domínio resolve igual. Divergência só com justificativa escrita no PR.

Quando em dúvida entre "explicar mais" ou "mostrar o código", mostre o código. Quando em dúvida entre criar abstração nova ou reusar a existente, reuse.
