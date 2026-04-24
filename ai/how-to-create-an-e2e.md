# Como Criar um Teste E2E do Zero

> **Leia isto PRIMEIRO para criar um novo teste E2E.**
> Stack alvo: Next.js + Auth.js v5 (credentials) + Prisma + Cypress.

---

## PADRAO OBRIGATORIO: Setup Base Environment

**TODO teste E2E COMECA COM ISTO:**

```typescript
import type { TestCredentials } from '../support/commands';

describe('Feature X E2E', () => {
  let credentials: TestCredentials;

  before(() => {
    // OBRIGATORIO: cria user isolado no Postgres via Prisma
    cy.task<TestCredentials>('setupBaseEnvironment').then((creds) => {
      credentials = creds;
    });
  });

  beforeEach(() => {
    // Login programatico (Auth.js credentials callback) + navegacao
    cy.loginProgrammatic(credentials);
    cy.visit('/contacts');
  });

  after(() => {
    // Cleanup: apaga o user criado (cascata cuida dos dados relacionados)
    if (credentials?.email) {
      cy.task('deleteUserByEmail', credentials.email);
    }
  });

  it('test 1', () => { /* ... */ });
  it('test 2', () => { /* ... */ });
});
```

**Nao tem excecao.** Todos os testes usam este padrao.

As tasks reais que existem em `cypress.config.ts`:

| Task | O que faz |
|------|-----------|
| `setupBaseEnvironment` | Cria `User` com `passwordHash` bcrypt e devolve `{ email, password, userId }` |
| `deleteUserByEmail` | `prisma.user.deleteMany({ where: { email } })` |
| `seedContacts` | `prisma.contact.createMany` para um `userId`, retorna contagem |

> Se precisar de outra task (ex.: `seedImportDrafts`), adicione em `cypress.config.ts` dentro de `setupNodeEvents` e exponha um helper em `cypress/support/api/`. Nunca chame Prisma direto de dentro de um spec.

---

## TL;DR - Resumo Executivo

| Etapa | O Que | Onde |
|-------|-------|------|
| **1. Analise** | Entender feature, mapear atores, verificar `data-testid` | Componentes React em `src/features/*/components` |
| **2. Estrutura** | Reaproveitar `cypress/support/{actions,assertions,api}` | `cypress/support/` |
| **3. Helpers** | Implementar **actions** (click, type), **assertions** (should), **api** (seed via task) | `cypress/support/actions|assertions|api/<domain>.ts` |
| **4. Teste** | Escrever `.cy.ts` com `before() + cy.task() + beforeEach()` usando helpers | `cypress/e2e/<feature>.cy.ts` |

**Padrao de Helpers (OBRIGATORIO):**

```typescript
// ERRADO: codigo duplicado direto no teste
cy.get('[data-testid=contacts-create-button]').click();
cy.get('[data-testid=contact-form-dialog]').should('be.visible');

// CORRETO: helper reutilizavel
openCreateContactDialog(); // 1 mudanca = todos os testes funcionam

// Actions (click, type)
export function openCreateContactDialog() { /* ... */ }

// Assertions (should, expect)
export function assertContactIsVisible({ name }: { name: string }) { /* ... */ }

// API (seed via cy.task -> Prisma)
export function seedContacts({ userId, count }: { userId: string; count: number }) { /* ... */ }
```

**Por Que?**
- **Manutencao**: mudanca no `data-testid` = atualizar 1 helper (nao 10 testes).
- **Legibilidade**: o `.cy.ts` le como documentacao da feature.
- **Consistencia**: mesmo comportamento em todos os testes.

---

## OBRIGATORIO: PLAN MODE Workflow (para IAs)

**CRITICO:** Se voce e uma IA recebendo pedido para criar teste E2E:

> **NAO COMECE A ESCREVER CODIGO IMEDIATAMENTE.**
>
> Entre em PLAN MODE, explore a feature, faca perguntas e APRESENTE UM PLANO antes de criar qualquer arquivo.

### Por Que PLAN MODE e Obrigatorio?

Sem PLAN MODE voce assume coisas sobre a feature:
- Assume que e um form simples (mas pode ser wizard multi-step como `ImportDraft`).
- Assume quais campos existem (sem ler o Server Action / schema Zod).
- Assume que tem `data-testid` (mas pode faltar).
- Assume o fluxo de usuario (mas pode ter revalidacao optimistic + rollback).
- Escreve testes que nao refletem a realidade.

Com PLAN MODE:
- Voce entende REALMENTE a feature.
- Descobre `data-testid` faltando ANTES de escrever o spec.
- Identifica fluxos reais vs. imaginarios.
- Decide se precisa de seed via Prisma ou se pode usar apenas UI.

---

## PLAN MODE Workflow (6 Etapas)

### Etapa 1: Explorar a Estrutura

**Pergunta:** "Onde fica esse componente, qual e o Server Action e qual e o schema Prisma envolvido?"

**Acoes:**
```bash
# UI
find src/features/<feature> -name "*.tsx"

# Server Actions (Next 16)
find src/features/<feature> -name "actions.ts" -o -name "*.action.ts"

# Schema
rg "model (Contact|ImportDraft)" prisma/schema.prisma
```

**Resultado:** mapa mental da feature: Component -> Server Action -> Prisma model.

---

### Etapa 2: Entender a Logica de Negocio

Perguntas:
1. Qual e o proposito da feature em 1 frase?
2. Quem usa? (usuario autenticado, dono do recurso, etc.)
3. Qual e o caminho feliz?
4. Quais validacoes (Zod schema) existem?
5. O que o Server Action retorna em caso de erro? (`{ error: { code } }` e exibido como `data-error-code` no toast/field).
6. Ha `revalidatePath` / `revalidateTag` apos mutacao?
7. Tem optimistic update (ex.: `useOptimistic`)?

---

### Etapa 3: Mapear Fluxos de Usuario

```
HAPPY PATH:
  User -> abre dialog -> preenche form -> submit -> Server Action -> revalidate -> ve item na lista

VALIDATION FAILURE (Zod):
  User -> preenche email invalido -> submit -> Server Action rejeita -> data-testid=contact-form-error-email
          com data-error-code="INVALID_EMAIL"

BUSINESS RULE FAILURE:
  User -> tenta criar duplicado -> Server Action throw -> toast-error com data-error-code="EMAIL_ALREADY_USED"

PERSISTENCIA:
  User -> cria item -> reload -> item ainda la (veio do Prisma, nao do state)
```

---

### Etapa 4: Verificar Integracao

Perguntas:
1. A feature chama Server Actions? Quais?
2. Precisa de dados pre-existentes (seed)?
3. Depende de sessao Auth.js? (praticamente sempre sim).
4. Precisa de outras entidades (ex.: `Contact` para `ImportDraft`)?

**Regra:** se o teste precisa de N itens pre-existentes, use `cy.task('seedContacts', ...)` via `seedContacts` helper. Nao crie 10 itens pela UI.

---

### Etapa 5: Auditar `data-testid`

> Este repo padroniza `data-testid` (nao `data-cy`). Todos os exemplos abaixo seguem essa convencao.

**Acoes:**
1. Abra o componente.
2. Para cada input, botao, container interativo e mensagem de erro, verifique se tem `data-testid`.
3. Para erros, valide que o elemento expoe tambem `data-error-code` com o codigo do dominio (ex.: `INVALID_EMAIL`, `EMAIL_ALREADY_USED`). Isso e o que as assertions como `assertFormError` e `assertToastError` checam.

**Se faltar: adicione ANTES de escrever o spec.**

```tsx
// ANTES
<input placeholder="Email" />
<button>Salvar</button>

// DEPOIS
<input data-testid="contact-form-email" placeholder="Email" />
<button data-testid="contact-form-submit">Salvar</button>

// Erro:
<span data-testid="contact-form-error-email" data-error-code={error.code}>
  {error.message}
</span>
```

---

### Etapa 6: Planejar os Testes

Decidir:
1. Quantos `it()` sao necessarios? (1 happy path + 1 por validacao importante + 1 de persistencia quando aplicavel).
2. Qual e o `beforeEach()`? `loginProgrammatic` + `cy.visit` quase sempre bastam.
3. Preciso de seed? (edicao/listagem/delecao em lote => sim; criacao => nao).
4. Posso reutilizar `before()` unico para todos os `it()`? (sim na maioria dos casos, porque o user e isolado).

---

## Template de PLAN MODE para Usar

```markdown
## PLAN MODE - [Feature Name]

### 1. Estrutura
- Localizacao: src/features/<feature>/
- Componente principal:
- Server Action(s):
- Prisma model(s):

### 2. Logica de Negocio
- Proposito (1 frase):
- Usuario tipo:
- Objetivo principal:

### 3. Fluxos Identificados
- Happy Path:
- Validacao (Zod):
- Regra de negocio:
- Persistencia:

### 4. Integracao
- Server Actions:
- Prisma models:
- Seed necessario? (cy.task):
- Dependencias:

### 5. data-testid Status
Presentes:
- [x] contacts-create-button
- [x] contact-form-dialog

Faltando:
- [ ] contact-form-error-email (com data-error-code)
- [ ] toast-error (com data-error-code)

### 6. Plano de Testes
before(() => cy.task('setupBaseEnvironment'))
beforeEach(() => { loginProgrammatic; cy.visit })
after(() => cy.task('deleteUserByEmail'))

it('happy path')
it('validacao Zod')
it('regra de negocio')

### 7. Proximos Passos
- [ ] Adicionar data-testid faltando
- [ ] Implementar helpers em cypress/support/(actions|assertions|api)/
- [ ] Escrever .cy.ts
```

---

## Exemplo: Usando PLAN MODE Corretamente

**Cenario:** "Cria teste E2E para a feature `ImportDraft` (ainda nao implementada)."

### ERRADO (sem PLAN MODE)
```
Dev: "Ok, vou criar um teste de form..."
// Assume que e um form simples
// Escreve helpers genericos
// Descobre depois que ImportDraft e um wizard em 3 passos com upload de CSV
// Refatora tudo
```

### CORRETO (com PLAN MODE)
```
1. Explora: src/features/imports/
   -> Descobre: wizard (upload -> mapear colunas -> confirmar) + Server Action processImportDraft

2. Entende: ImportDraft consome fixture imports-sample.csv, gera Contact em massa

3. Mapeia fluxos:
   - Happy path: upload CSV -> map -> confirm -> ve contacts listados
   - Erro: CSV invalido -> data-error-code="INVALID_CSV"
   - Persistencia: reload apos import -> contacts ainda la

4. Verifica integracao:
   - Server Action: processImportDraft
   - Seed: nenhum (o import e o ponto do teste)
   - Fixture: cypress/fixtures/imports-sample.csv

5. Audita data-testid:
   - Faltam: import-wizard-step-*, import-map-column-<field>

6. Plano:
   before() UMA VEZ
   it('happy path do wizard')
   it('rejeita CSV invalido')
   it('persiste contatos apos reload')

7. Apresenta PLANO -> user aprova -> implementa
```

---

## Fase 1: Analise e Estrutura

### Passo 1: Entender a Feature

Escreva a historia do usuario em **1 frase clara**:

```
ERRADO: "Criar contact E2E"
CORRETO: "Um usuario autenticado cria um contato, edita o nome e deleta, validando
          que a lista reflete cada operacao"
```

### Passo 2: Mapear Atores e Estado Inicial

```typescript
// Exemplo: Contacts CRUD
- testUser: criado via cy.task('setupBaseEnvironment')
- estado inicial: lista vazia (assertContactCount(0))
- token/sessao: cookie de sessao Auth.js gravado por loginProgrammatic
```

### Passo 3: Verificar Instrumentacao (`data-testid`)

**Antes de escrever qualquer teste**, abra o componente e confira:
- Todos os inputs tem `data-testid`?
- Todos os botoes tem `data-testid`?
- Containers principais (dialog, list, empty-state) tem `data-testid`?
- Erros expoem `data-testid` + `data-error-code`?

Se nao, adicione primeiro (sem isso, assertions falham ou viram fragil `cy.contains`).

### Passo 4: Estrutura de Pastas

Este repo NAO usa pastas por-dominio dentro de `cypress/e2e/`. A convencao e:

```
cypress/
├── e2e/
│   └── <feature>.cy.ts               # um spec por feature (contacts-crud.cy.ts, imports-wizard.cy.ts)
├── fixtures/
│   ├── test-user.json
│   ├── contacts-sample.json
│   └── imports-sample.csv
└── support/
    ├── e2e.ts                        # entrypoint, importa commands
    ├── commands.ts                   # cy.loginProgrammatic
    ├── actions/
    │   ├── contacts.actions.ts       # openCreateContactDialog, fillContactForm, ...
    │   └── <feature>.actions.ts
    ├── assertions/
    │   ├── contacts.assertions.ts    # assertContactIsVisible, assertFormError, ...
    │   └── <feature>.assertions.ts
    └── api/
        ├── contacts.api.ts           # seedContacts via cy.task
        └── <feature>.api.ts
```

> **Regra:** cada novo dominio ganha 3 arquivos em `support/` (actions, assertions, api) e 1 arquivo em `e2e/`. Nao crie `support/navigation/` nem `support/form/` se uma acao couber dentro de `actions/`.

---

## Fase 2: Implementar Helpers

Helpers sao **pequenas funcoes reutilizaveis** que encapsulam lidar com a UI ou com a task node. Divida por responsabilidade.

### 2.1 Actions Helpers (OBRIGATORIO)

**Responsabilidade:** encapsular TODAS as acoes de interacao (click, type, select).

**Exemplo real** (`cypress/support/actions/contacts.actions.ts`):

```typescript
/// <reference types="cypress" />

export interface ContactFormData {
  name: string;
  email: string;
  phone?: string;
}

export function openCreateContactDialog(): void {
  cy.get('[data-testid=contacts-create-button]').click();
  cy.get('[data-testid=contact-form-dialog]').should('be.visible');
}

export function fillContactForm(data: ContactFormData): void {
  cy.get('[data-testid=contact-form-name]').clear().type(data.name);
  cy.get('[data-testid=contact-form-email]').clear().type(data.email);
  if (data.phone) {
    cy.get('[data-testid=contact-form-phone]').clear().type(data.phone);
  }
}

export function submitContactForm(): void {
  cy.get('[data-testid=contact-form-submit]').click();
}

export function clickEditContact({ index }: { index: number }): void {
  cy.get('[data-testid=contact-row]').eq(index).find('[data-testid=contact-edit-button]').click();
  cy.get('[data-testid=contact-form-dialog]').should('be.visible');
}

export function clickDeleteContact({ index }: { index: number }): void {
  cy.get('[data-testid=contact-row]').eq(index).find('[data-testid=contact-delete-button]').click();
  cy.get('[data-testid=contact-delete-confirm-dialog]').should('be.visible');
}

export function confirmDelete(): void {
  cy.get('[data-testid=contact-delete-confirm-button]').click();
  cy.get('[data-testid=contact-delete-confirm-dialog]').should('not.exist');
}
```

**Padrao de Nomenclatura:**
- `openXxxDialog()` / `closeXxxDialog()`
- `fillXxxForm(data)` / `submitXxxForm()`
- `clickEditXxx({ index })` / `clickDeleteXxx({ index })`
- `confirmXxx()` / `cancelXxx()`

**Por que parametros nomeados (`{ index }`) em vez de posicionais?**
- Legibilidade no spec: `clickEditContact({ index: 0 })` ganha de `clickEditContact(0)`.
- Extensivel sem breaking change: da para adicionar `{ index, waitForToast: true }` depois.

### 2.2 Assertions Helpers (OBRIGATORIO)

**Responsabilidade:** encapsular TODAS as validacoes (`should`, `expect`).

**Exemplo real** (`cypress/support/assertions/contacts.assertions.ts`):

```typescript
/// <reference types="cypress" />

export function assertContactIsVisible({ name }: { name: string }): void {
  cy.get('[data-testid=contacts-list]')
    .find('[data-testid=contact-row]')
    .contains(name)
    .should('be.visible');
}

export function assertContactIsNotVisible({ name }: { name: string }): void {
  cy.get('[data-testid=contacts-list]').should('not.contain.text', name);
}

export function assertContactCount(count: number): void {
  if (count === 0) {
    cy.get('[data-testid=contacts-empty-state]').should('be.visible');
    return;
  }
  cy.get('[data-testid=contacts-list]')
    .find('[data-testid=contact-row]')
    .should('have.length', count);
}

export function assertFormError({ field, code }: { field: string; code: string }): void {
  cy.get(`[data-testid=contact-form-error-${field}]`)
    .should('be.visible')
    .and('have.attr', 'data-error-code', code);
}

export function assertToastError({ code }: { code: string }): void {
  cy.get('[data-testid=toast-error]')
    .should('be.visible')
    .and('have.attr', 'data-error-code', code);
}
```

**Padrao de Nomenclatura:**
- `assertXxxIsVisible()` / `assertXxxIsNotVisible()`
- `assertXxxCount(n)` (trate o caso `0` -> valida `empty-state`)
- `assertFormError({ field, code })` (codigo vem de `data-error-code`, nao da mensagem humana)
- `assertToastError({ code })`

> **NUNCA asserte por mensagem humana** (`cy.contains('Email invalido')`). O texto muda por i18n/copy. Asserte por `data-error-code`, que e contrato entre dominio e teste.

### 2.3 API Helpers (Seed via `cy.task`)

**Responsabilidade:** criar dados de setup rapido via Prisma (Node context), nao pela UI.

**Estrategia:**
- **Seed via `cy.task`** = rapido (ms), bate direto no Postgres via Prisma.
- **Acao via UI** = testa o fluxo real do usuario.
- **Tudo via UI** = lento e fragil.

**Exemplo real** (`cypress/support/api/contacts.api.ts`):

```typescript
/// <reference types="cypress" />

/**
 * Popula contatos para um usuario via cy.task (Prisma em Node).
 * Preferir este helper a criar contatos pela UI em cenarios de setup.
 */
export function seedContacts({
  userId,
  count,
}: {
  userId: string;
  count: number;
}): Cypress.Chainable<number> {
  return cy.task<number>('seedContacts', { userId, count });
}
```

E a task correspondente em `cypress.config.ts`:

```typescript
async seedContacts({ userId, count }: { userId: string; count: number }) {
  const rows = Array.from({ length: count }, () => ({
    userId,
    name: faker.person.fullName(),
    email: faker.internet.email().toLowerCase(),
    phone: faker.phone.number(),
  }));
  await prisma.contact.createMany({ data: rows });
  return rows.length;
},
```

**Uso no spec:**

```typescript
import { seedContacts } from '../support/api/contacts.api';

beforeEach(() => {
  cy.loginProgrammatic(credentials);
  seedContacts({ userId: credentials.userId, count: 10 });
  cy.visit('/contacts');
});

it('lista 10 contatos seedados', () => {
  assertContactCount(10);
});
```

**Quando usar Seed vs. UI:**

| Cenario | Estrategia | Exemplo |
|---------|-----------|---------|
| Testar **criacao** | 100% UI | `it('cria contato via dialog')` |
| Testar **edicao** | Seed + UI | `seedContacts(3)` -> edita via UI |
| Testar **listagem** / **paginacao** | Seed + UI | `seedContacts(50)` -> valida pagina |
| Testar **delecao** | Seed + UI | `seedContacts(1)` -> deleta via UI |
| **Import** de CSV | UI + fixture | `cy.fixture('imports-sample.csv')` |

**Checklist de API Helpers:**
- [ ] A task existe em `cypress.config.ts` dentro de `setupNodeEvents`?
- [ ] O helper em `cypress/support/api/` expoe `Cypress.Chainable<T>` com o tipo real do retorno?
- [ ] O helper recebe `userId` (ou o que identificar o dono) para garantir isolamento?
- [ ] O nome do arquivo casa com o dominio (`contacts.api.ts`, `imports.api.ts`).

### 2.4 `cy.loginProgrammatic` (ja existe)

**Nunca faca login pela UI em spec.** O repo ja expoe `cy.loginProgrammatic(credentials)` em `cypress/support/commands.ts`, que:
1. Pega CSRF em `/api/auth/csrf`.
2. POST em `/api/auth/callback/credentials` (rota do Auth.js credentials provider).
3. Envolve tudo em `cy.session(email, ..., { validate })`, entao a sessao e reaproveitada entre specs do mesmo user.

```typescript
cy.loginProgrammatic(credentials);
// cookie next-auth.session-token ja gravado; qualquer cy.visit depois disso e autenticado
```

Nao precisa recriar esse command. Se precisar de login com provedor diferente (ex.: email magic link), adicione um novo command ao lado, nao substitua.

---

## Fase 3: Escrever o Teste (`.cy.ts`)

Agora voce escreve o teste **apenas chamando helpers**. O spec deve ler como uma historia de usuario.

### Padrao Obrigatorio: `before()` + `cy.task()` + `beforeEach()`

**CRITICO PARA PERFORMANCE E CONSISTENCIA:**

```typescript
// cypress/e2e/contacts-crud.cy.ts

import {
  openCreateContactDialog,
  fillContactForm,
  submitContactForm,
  clickEditContact,
  clickDeleteContact,
  confirmDelete,
} from '../support/actions/contacts.actions';
import {
  assertContactIsVisible,
  assertContactIsNotVisible,
  assertContactCount,
  assertFormError,
  assertToastError,
} from '../support/assertions/contacts.assertions';
import type { TestCredentials } from '../support/commands';

describe('Contacts - CRUD', () => {
  let credentials: TestCredentials;

  // OBRIGATORIO: setup UMA VEZ para todos os it()
  before(() => {
    cy.task<TestCredentials>('setupBaseEnvironment').then((creds) => {
      credentials = creds;
      Cypress.env('credentials', creds);
    });
  });

  // beforeEach: login + navegacao (reutiliza sessao gracas ao cy.session)
  beforeEach(() => {
    cy.loginProgrammatic(credentials);
    cy.visit('/contacts');
  });

  // Cleanup apos TODOS os testes
  after(() => {
    if (credentials?.email) {
      cy.task('deleteUserByEmail', credentials.email);
    }
  });

  it('cria, edita e deleta um contato (happy path)', () => {
    assertContactCount(0);

    openCreateContactDialog();
    fillContactForm({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '+55 11 99999-0000',
    });
    submitContactForm();

    assertContactIsVisible({ name: 'Ada Lovelace' });
    assertContactCount(1);

    clickEditContact({ index: 0 });
    fillContactForm({ name: 'Ada Byron Lovelace', email: 'ada@example.com' });
    submitContactForm();

    assertContactIsVisible({ name: 'Ada Byron Lovelace' });

    clickDeleteContact({ index: 0 });
    confirmDelete();

    assertContactIsNotVisible({ name: 'Ada Byron Lovelace' });
    assertContactCount(0);
  });

  it('bloqueia email invalido (validation failure)', () => {
    openCreateContactDialog();
    fillContactForm({ name: 'Grace Hopper', email: 'not-an-email' });
    submitContactForm();

    assertFormError({ field: 'email', code: 'INVALID_EMAIL' });
    assertContactCount(0);
  });

  it('rejeita email duplicado (business rule failure)', () => {
    openCreateContactDialog();
    fillContactForm({ name: 'Alan Turing', email: 'alan@example.com' });
    submitContactForm();
    assertContactIsVisible({ name: 'Alan Turing' });

    openCreateContactDialog();
    fillContactForm({ name: 'Alan T.', email: 'alan@example.com' });
    submitContactForm();

    assertToastError({ code: 'EMAIL_ALREADY_USED' });
    assertContactCount(1);
  });
});
```

Note que:
- Nenhum `cy.get()` cru dentro de `it()`.
- Toda assercao bate em `data-testid` e `data-error-code` (contrato, nao copy).
- Setup caro (`setupBaseEnvironment`) roda uma vez por `describe`.
- Login usa `cy.session`, entao o segundo `beforeEach` nao refaz a request de login.

---

## Padrao de Performance Obrigatorio

**ANTI-PADRAO: setup a cada `it()` (LENTO)**
```typescript
describe('Contacts', () => {
  it('test 1', () => {
    cy.task<TestCredentials>('setupBaseEnvironment').then((creds) => { // LENTO
      cy.loginProgrammatic(creds);
      // ...
    });
  });

  it('test 2', () => {
    cy.task<TestCredentials>('setupBaseEnvironment').then((creds) => { // LENTO DE NOVO
      cy.loginProgrammatic(creds);
      // ...
    });
  });
});
```

**PADRAO: setup UMA VEZ, multiplos `it()` (RAPIDO)**
```typescript
describe('Contacts', () => {
  let credentials: TestCredentials;

  before(() => {
    cy.task<TestCredentials>('setupBaseEnvironment').then((creds) => {
      credentials = creds;
    });
  });

  beforeEach(() => {
    cy.loginProgrammatic(credentials); // cy.session reusa
    cy.visit('/contacts');
  });

  after(() => {
    if (credentials?.email) cy.task('deleteUserByEmail', credentials.email);
  });

  it('test 1', () => { /* ... */ });
  it('test 2', () => { /* ... */ });
  it('test 3', () => { /* ... */ });
});
```

**Ganho:** 3 testes = 1 `cy.task('setupBaseEnvironment')`, nao 3.

---

## Exemplos Praticos

### Exemplo 1: Contacts CRUD (ja existe)

**Arquivo:** `cypress/e2e/contacts-crud.cy.ts`
**Caracteristicas:** CRUD simples, 3 cenarios (happy path, validation failure, business rule failure).
**Use como template** sempre que a feature for um form + lista de recursos proprios do user.

Ver secao anterior para o codigo completo.

### Exemplo 2: ImportDraft (ainda nao implementada, desafio do workshop)

**Arquivo alvo:** `cypress/e2e/imports-wizard.cy.ts`
**Caracteristicas:** multi-step, upload de fixture CSV, seed nao necessario (o import e o teste).

Esboco:

```typescript
import type { TestCredentials } from '../support/commands';
import {
  openImportWizard,
  uploadImportsCsv,
  mapColumn,
  confirmImport,
} from '../support/actions/imports.actions';
import {
  assertImportSummaryContactsCount,
  assertImportError,
} from '../support/assertions/imports.assertions';
import { assertContactCount } from '../support/assertions/contacts.assertions';

describe('Imports - Wizard E2E', () => {
  let credentials: TestCredentials;

  before(() => {
    cy.task<TestCredentials>('setupBaseEnvironment').then((creds) => {
      credentials = creds;
    });
  });

  beforeEach(() => {
    cy.loginProgrammatic(credentials);
    cy.visit('/contacts');
  });

  after(() => {
    if (credentials?.email) cy.task('deleteUserByEmail', credentials.email);
  });

  it('importa contatos validos a partir de CSV (happy path)', () => {
    openImportWizard();
    uploadImportsCsv({ fixture: 'imports-sample.csv' });
    mapColumn({ source: 'nome', target: 'name' });
    mapColumn({ source: 'email_contato', target: 'email' });
    confirmImport();

    assertImportSummaryContactsCount(3);
    cy.visit('/contacts');
    assertContactCount(3);
  });

  it('rejeita CSV sem coluna email', () => {
    openImportWizard();
    uploadImportsCsv({ fixture: 'imports-sample.csv' }); // variacao sem email no futuro
    // ... simplificado
    assertImportError({ code: 'INVALID_CSV' });
    cy.visit('/contacts');
    assertContactCount(0);
  });
});
```

> Os helpers `openImportWizard`, `uploadImportsCsv`, `assertImportError` ainda nao existem. Ao implementar a feature do desafio, crie-os em `cypress/support/actions/imports.actions.ts` e `cypress/support/assertions/imports.assertions.ts`, seguindo os padroes dos de Contacts.

### Exemplo 3: Sua Feature (Use PLAN MODE primeiro)

**NAO ha exemplo aqui propositalmente.**

Por que? Porque cada feature e diferente:
- Uma pode ser form simples (use Exemplo 1).
- Outra pode ser wizard multi-step (use Exemplo 2).
- Outra pode ser lista com filtros + paginacao.

**Use o PLAN MODE acima** para sua feature especifica. So depois de aprovado o plano, adapte um dos templates.

---

## Checklist Completo de Criacao

### Fase PLAN MODE (antes de escrever codigo)
- [ ] Explorei o componente e o Server Action?
- [ ] Entendi a logica de negocio em 1 frase?
- [ ] Mapeei todos os fluxos (happy, validacao, regra de negocio, persistencia)?
- [ ] Identifiquei modelos Prisma e dependencias?
- [ ] Auditei `data-testid` (presentes + faltando)?
- [ ] Defini se preciso de seed via `cy.task`?
- [ ] Apresentei o PLANO via ExitPlanMode?
- [ ] User aprovou antes de implementar?

### Fase IMPLEMENTACAO (depois da aprovacao)
- [ ] Adicionei `data-testid` + `data-error-code` faltando nos componentes?
- [ ] Se precisei de seed novo, criei a `task` em `cypress.config.ts` E o helper em `cypress/support/api/`?
- [ ] Actions em `cypress/support/actions/<feature>.actions.ts` com nomes consistentes (`openXxx`, `fillXxx`, `clickXxx`)?
- [ ] Assertions em `cypress/support/assertions/<feature>.assertions.ts` usando `data-testid` e `data-error-code` (nunca copy)?
- [ ] Spec em `cypress/e2e/<feature>.cy.ts` sem nenhum `cy.get()` cru?
- [ ] `before()` cria user + `after()` limpa?
- [ ] `beforeEach()` faz `loginProgrammatic` + `cy.visit`?
- [ ] Testes nao dependem de ordem (podem rodar em qualquer ordem)?

### Fase VALIDACAO (antes de submeter)
- [ ] `npm run build` passa (type-check)?
- [ ] `npm run lint` passa?
- [ ] `npx cypress run --spec cypress/e2e/<feature>.cy.ts` passa localmente?
- [ ] Rodei 2x seguidas para garantir que nao ha flake (state sujo do user anterior)?
- [ ] Depois do `after()`, o user realmente foi apagado? (`deleteUserByEmail` deve estar presente).

---

## Regras Invioláveis

1. **Zero `cy.get()` cru dentro de `it()`.** Tudo via helper em `actions/` ou `assertions/`.
2. **Login sempre programatico** via `cy.loginProgrammatic`. Nunca pela UI.
3. **Setup via Prisma task**, nao via UI, quando o objetivo e pre-carregar dados.
4. **Assertions descritivas** por `data-testid` + `data-error-code`. Nunca por copy.
5. **User isolado por `describe`**: cada `describe` cria e destroi seu proprio user.
6. **Spec le como historia**: quem nunca viu o produto deveria conseguir descrever a feature lendo o `.cy.ts`.
7. **Nomes consistentes**: `<feature>.actions.ts`, `<feature>.assertions.ts`, `<feature>.api.ts`, `<feature>.cy.ts`.
8. **Parametros nomeados** (`{ index }`, `{ userId, count }`) em vez de posicionais.
9. **Erros tem contrato**: toda mensagem de erro renderizada deve ter `data-error-code`. Isso vale para form field errors e toasts.
10. **Nenhum `cy.wait(n)` arbitrario.** Use espera por elemento (`.should('be.visible')`, `.should('not.exist')`).

---

## Antipatterns (NAO FACA)

```typescript
// 1. Asserte por copy humana (quebra em i18n)
cy.contains('Email invalido').should('be.visible'); // RUIM
assertFormError({ field: 'email', code: 'INVALID_EMAIL' }); // BOM

// 2. Login via UI
cy.visit('/login');
cy.get('#email').type(email); // RUIM
cy.loginProgrammatic(credentials); // BOM

// 3. Seed de 10 contatos via UI
for (let i = 0; i < 10; i++) { openCreateContactDialog(); /* ... */ } // RUIM
seedContacts({ userId, count: 10 }); // BOM

// 4. cy.wait fixo
cy.wait(2000); // RUIM
cy.get('[data-testid=contacts-list]').should('be.visible'); // BOM

// 5. Setup dentro de cada it()
it('t1', () => { cy.task('setupBaseEnvironment') /* ... */ }); // RUIM
it('t2', () => { cy.task('setupBaseEnvironment') /* ... */ }); // RUIM
// Use before() uma vez

// 6. cy.get direto no spec
it('t', () => {
  cy.get('[data-testid=contacts-create-button]').click(); // RUIM
  openCreateContactDialog(); // BOM
});

// 7. Reaproveitar user entre describes
// RUIM: beforeAll global, testes do describe A poluem describe B
// BOM: cada describe tem seu before()/after()
```

---

## Debugando? Teste Falhando?

| Problema | Causa Provavel | Solucao |
|----------|---------------|---------|
| `Timed out retrying ... expected to find element '[data-testid=...]'` | `data-testid` ausente ou com typo | Abra o componente e adicione/corrija o `data-testid`. |
| `Element is not visible because its parent has CSS ...` | Animacao de dialog ainda rodando | Aumente timeout na action (`.should('be.visible')` antes de interagir). |
| Login retorna 401 | Credenciais erradas ou `NEXTAUTH_SECRET` divergente entre app e Cypress | Confira `.env.local`: `NEXTAUTH_SECRET` precisa ser o mesmo que o app usa. |
| `deleteUserByEmail` deixa dados orfaos | Faltou cascata no schema Prisma | Em `prisma/schema.prisma`, garanta `onDelete: Cascade` nas relacoes dependentes do `User`. |
| Teste passa sozinho, falha em CI | Flake de seed concorrente | Garanta que `setupBaseEnvironment` gera email unico (faker) e que o spec chama `after()` com `deleteUserByEmail`. |
| `data-error-code` nao aparece | Component nao propaga o codigo do Server Action | No form, ao receber `{ error: { code } }`, renderize no elemento de erro com `data-error-code={code}`. |
| `cy.session` nao re-loga | Cache antigo | Rode `npx cypress cache clear` + reinicie. Ou mude a chave do `cy.session` (1o argumento). |

---

## Proximos Passos

1. Entenda a feature (PLAN MODE).
2. Adicione `data-testid` + `data-error-code`.
3. Implemente helpers em `cypress/support/(actions|assertions|api)/`.
4. Escreva o `.cy.ts` em `cypress/e2e/`.
5. Rode `npx cypress open` local para iterar, depois `npx cypress run` para fechar.
6. Valide `npm run build` e `npm run lint`.

Boa sorte.
