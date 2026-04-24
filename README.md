# Workshop Challenge

Template do desafio final do **Workshop Claude Code na Prática**. Um app Next.js 16 + Prisma + Postgres pronto para você clonar, subir local e implementar a feature de **Import de CSV com dry-run** seguindo DDD, usando Claude Code como par.

---

## Pré-requisitos

- **Node.js 20+** (`node --version`)
- **Docker** e **Docker Compose**
  - macOS (terminal-only): `brew install colima docker docker-compose && colima start`
  - macOS (GUI): Docker Desktop
  - Linux: Docker Engine + plugin compose
- **Claude Code** instalado e autenticado (`claude --version`)

---

## Setup passo-a-passo

### 1. Instalar dependências

```bash
npm install
```

### 2. Configurar variáveis de ambiente

```bash
cp .env.example .env
```

O `.env` já vem com `DATABASE_URL` apontando para o Postgres local que subimos no próximo passo. Não precisa editar nada.

### 3. Subir o Postgres local

```bash
npm run db:up
```

Isso roda `docker compose up -d` e sobe um Postgres 16 na porta `5432` com credenciais `workshop/workshop/workshop`.

**Verifique que subiu:**

```bash
docker ps | grep postgres
```

### 4. Aplicar o schema no banco

```bash
npm run db:migrate
```

Isso cria as tabelas `User` e `Contact` via Prisma.

> ⚠️ Se pular este passo, o login falha com `The table "public.User" does not exist`.

### 5. Popular o banco com dados de teste

```bash
npm run db:seed
```

Cria 2 usuários (`test@workshop.dev`, `bob@workshop.dev`, senha `workshop123`) e 30 contatos distribuídos entre eles.

### 6. Rodar o dev server

```bash
npm run dev
```

Abra [http://localhost:7003](http://localhost:7003) e faça login com `test@workshop.dev` / `workshop123`.

### 7. Rodar a suíte Cypress

A spec de referência (`cypress/e2e/contacts-crud.cy.ts`) cobre criar / editar / deletar + validação de email + duplicidade. Ela é seu espelho do padrão — **o desafio final exige escrever uma spec equivalente para a feature de import**.

**Modo interativo (GUI, ótimo pra debugar):**

```bash
npm run cypress:open
```

**Modo headless (CI-like):**

```bash
npm run cypress:run
```

**End-to-end completo (sobe dev server, roda Cypress, derruba):**

```bash
npm run e2e
```

> ⚠️ Cypress precisa do banco com schema aplicado e seed rodado. As tasks em `cypress.config.ts` (`setupBaseEnvironment`, `deleteUserByEmail`, `prismaQuery`) falam direto com o Postgres via Prisma.

**Estrutura Cypress:**

```
cypress/
├── e2e/                      # specs .cy.ts — uma por feature
│   └── contacts-crud.cy.ts   # referência viva do padrão
├── support/
│   ├── commands.ts           # cy.loginProgrammatic (Auth.js v5)
│   ├── actions/              # helpers de ação (click, fill, submit)
│   ├── assertions/           # helpers de asserção (assertX, assertCount)
│   └── api/                  # helpers de seed via cy.task('prismaQuery', ...)
└── fixtures/                 # dados de teste (JSON, CSV)
```

**Regras de ouro** (detalhadas em `ai/how-to-create-an-e2e.md`):

- **Zero `cy.get()` cru na spec** — tudo via helper em `support/actions/` ou `support/assertions/`.
- **Seletor padrão: `data-cy`** — nunca classe Tailwind.
- **Seed via `cy.task('prismaQuery', ...)`** — um helper por domínio em `support/api/`, nunca Prisma no browser.
- **Login programático** — `cy.loginProgrammatic(credentials)`, nunca preenche o form de login.
- **Cobertura mínima por spec: 1 feliz + 2 falhas.**

Antes de escrever E2E, delegue ao subagent `project-e2e-designer` — ele lê o guide + os helpers existentes e monta a spec no padrão.

---

## Credenciais de teste

| Email                | Senha         |
| -------------------- | ------------- |
| `test@workshop.dev` | `workshop123` |
| `bob@workshop.dev`   | `workshop123` |

---

## Troubleshooting

### Login falha com "The table `public.User` does not exist"

Você pulou o `npm run db:migrate`. Rode:

```bash
npm run db:migrate && npm run db:seed
```

### `docker compose up -d` — "unknown shorthand flag: 'd'"

Seu Docker não tem o plugin compose ativo. Use o binário antigo ou instale:

```bash
brew install docker-compose
# ou use o script que já trata ambos
npm run db:up
```

### Porta 5432 em uso

Você já tem outro Postgres rodando. Derrube o antigo ou mude a porta em `docker-compose.yml`.

### Resetar tudo e começar do zero

```bash
npm run db:reset   # dropa e recria o schema + aplica seed
```

---

## Estrutura

```
src/domains/                       → camadas DDD por feature (domain, application, infrastructure, presentation)
src/app/                           → App Router (pages, layouts, Server Actions consumidas pela UI)
src/lib/                           → prisma singleton, utils de auth
ai/
├── server-structure.md            → regras de domain/application/infrastructure + Server Actions
├── client-structure.md            → regras de presentation/ e src/app/ (components, hooks, forms, modais)
└── how-to-create-an-e2e.md        → workflow obrigatório de Cypress
.claude/
├── agents/
│   ├── backend-ddd-specialist.md  → projeta camada de servidor lendo server-structure.md
│   ├── frontend-ddd-specialist.md → projeta camada de apresentação lendo client-structure.md
│   └── project-e2e-designer.md    → escreve spec Cypress lendo how-to-create-an-e2e.md
├── skills/commit/                 → skill /commit (mensagem no padrão do time)
└── settings.json                  → hooks: PostToolUse (typecheck) + Stop (typecheck final)
cypress/                           → suite de E2E + fixtures
prisma/                            → schema + seed
```

---

## Comandos

| Script                 | O que faz                                    |
| ---------------------- | -------------------------------------------- |
| `npm run dev`          | Next dev server                              |
| `npm run build`        | Build de produção (também valida tipos)      |
| `npm run start`        | Serve o build                                |
| `npm run lint`         | ESLint                                       |
| `npm run db:up`        | Sobe Postgres via docker compose             |
| `npm run db:down`      | Derruba Postgres                             |
| `npm run db:migrate`   | Aplica/gera migrations Prisma                |
| `npm run db:seed`      | Popula com 2 users + 30 contatos             |
| `npm run db:reset`     | Reseta o banco (migrate reset --force)       |
| `npm run db:studio`    | Abre Prisma Studio em http://localhost:5555  |
| `npm run cypress:open` | Cypress interativo                           |
| `npm run cypress:run`  | Cypress headless                             |
| `npm run e2e`          | Sobe dev + roda Cypress + derruba (CI-like)  |

---

## Stack

- Next.js 16 (App Router, Server Actions)
- TypeScript strict
- Tailwind v4 (`@theme` inline, sem `tailwind.config.js`)
- Prisma ORM + Postgres 16
- Auth.js v5 (Credentials provider)
- Cypress E2E

---

## Desafio final

A spec completa vive em [`CHALLENGE.md`](./CHALLENGE.md). Antes de abrir o editor:

1. Leia a spec inteira
2. Leia `ai/server-structure.md`, `ai/client-structure.md` e `ai/how-to-create-an-e2e.md`
3. Cole a spec no Plan Mode (`Shift + Tab 2x` para plan mode)
4. Delegue aos 3 subagents pré-configurados em `.claude/agents/`:
   - `backend-ddd-specialist` para domain + application + infrastructure + Server Actions
   - `frontend-ddd-specialist` para pages + components + hooks
   - `project-e2e-designer` para a spec Cypress
5. Rode com Auto Mode (`Shift + Tab` até `auto`)
6. Deixe os hooks em `.claude/settings.json` rodarem typecheck após cada edit
7. Use a skill `/commit` pra gerar a mensagem final no padrão
