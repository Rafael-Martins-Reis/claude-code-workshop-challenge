# Regras de Arquitetura DDD para o Cliente (Next.js 16 + Server Actions) - Versão 3.0

## DOCUMENTO DESTINADO À INSTRUÇÃO DE IA

Este documento define as regras **OBRIGATÓRIAS** para IA implementar, modificar e manter o **cliente** deste projeto Next.js 16 usando Domain-Driven Design (DDD) adaptado para frontend. As regras são prescritivas, mas incluem justificativas e cenários de ajuste para pragmatismo. A arquitetura utiliza Next.js 16 com App Router, **Server Actions** (nada de Apollo/GraphQL), **Prisma + Postgres** como fonte de dados, **Auth.js v5** para sessão, **Tailwind v4** (com `@theme` inline em `globals.css`), e implementa DDD Híbrido com separação clara entre Domain, Application, Infrastructure e Presentation.

> **IMPORTANTE**: IA NUNCA deve assumir ou inventar nomes de domínios sem consultar. Sempre seguir os templates e padrões definidos. Este guide é sobre o **cliente**: components, containers, hooks, UI state e forms. O guide de servidor (regras de use-case, repository, mapper, etc.) é responsabilidade de outro documento.

> **Referência viva no repo**: o domínio `src/domains/contacts/` é a implementação canônica que todo novo domínio deve imitar. Quando este documento mostra exemplo concreto, é esse o padrão.

---

## Índice

### Parte I: Fundamentos DDD (Frontend)

1. [Premissas e Filosofia](#1-premissas-e-filosofia)
2. [Conceitos Fundamentais de DDD no Cliente](#2-conceitos-fundamentais-de-ddd-no-cliente)
   - 2.1 Domain Layer no Cliente
   - 2.2 Value Objects (Cliente)
   - 2.3 Entities vs Props vs `ContactProps`
   - 2.4 Bounded Contexts
3. [Estrutura do Projeto (DDD Híbrido)](#3-estrutura-do-projeto-ddd-híbrido)
   - 3.1 As Quatro Camadas
   - 3.2 Estrutura de Pastas Padrão
   - 3.3 Regras de Dependência entre Camadas
4. [Ports e Adapters (Cliente)](#4-ports-e-adapters-cliente)
   - 4.1 Inbound Ports (Server Actions como Interfaces)
   - 4.2 Outbound Ports (Repository Interfaces)
   - 4.3 Adapters (Prisma Repositories)

### Parte II: Implementação Técnica

5. [Naming Conventions](#5-naming-conventions)
6. [Camadas da Arquitetura](#6-camadas-da-arquitetura)
   - 6.1 Domain Layer (Invariantes e Tipos de Apresentação)
   - 6.2 Application Layer (Use Cases e Services)
   - 6.3 Infrastructure Layer (Prisma, Mappers)
   - 6.4 Presentation Layer (Server Actions, Components)
7. [State Management Strategy](#7-state-management-strategy)
8. [Error Handling](#8-error-handling)
9. [Server Actions Integration](#9-server-actions-integration)
10. [Performance e Otimização](#10-performance-e-otimização)

### Parte III: Qualidade e Operações

11. [Estratégia de Testes (Cypress-First)](#11-estratégia-de-testes-cypress-first)
12. [Acessibilidade](#12-acessibilidade)
13. [Migration Guide](#13-migration-guide)

### Parte IV: Regras Críticas

- [Problemas Críticos e Soluções](#problemas-críticos-e-soluções)
- [Regras Obrigatórias](#regras-obrigatórias)

---

## Problemas Críticos e Soluções

### PROBLEMA CRÍTICO: Client Components Fazendo Tudo

**Erro Descoberto:**
Client components que abrem o Prisma direto, executam `fetch('/api/...')` com lógica de mutação embutida, e misturam estado de UI com efeito de servidor.

```tsx
// INCORRETO: client component conhece a infra
"use client";
import { prisma } from "@/lib/prisma"; // PROIBIDO no client

export function ContactsListBad() {
  const [items, setItems] = useState<ContactProps[]>([]);
  useEffect(() => {
    // PROIBIDO: Prisma jamais roda no browser
    prisma.contact.findMany().then(setItems);
  }, []);
  return <ul>{/* ... */}</ul>;
}
```

**Problema:**
- Viola a separação cliente/servidor do App Router
- Impossível testar isoladamente
- Vaza credenciais e schema
- Acoplamento forte com infraestrutura

**SOLUÇÃO CORRETA:**

O client component chama **Server Actions** (do arquivo `presentation/actions/*.actions.ts`) via `useTransition`. A action é a porta única entre UI e servidor. Veja `src/app/contacts/components/contacts-list.tsx`:

```tsx
"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import type { ContactProps } from "@/domains/contacts/domain/contact.types";
import { searchContactsAction } from "@/domains/contacts/presentation/actions/contact.actions";

export function ContactsList({ initialContacts }: { initialContacts: ContactProps[] }) {
  const [contacts, setContacts] = useState<ContactProps[]>(initialContacts);
  const [search, setSearch] = useState("");
  const [isPending, startTransition] = useTransition();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      startTransition(async () => {
        const res = await searchContactsAction({ search: search || undefined });
        if (res.ok) setContacts(res.data);
      });
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [search]);

  // render ...
}
```

**Princípios:**
- `"use client"` só em arquivos que precisam — prefira server components como shells.
- Zero import de `@/lib/prisma` em cliente.
- Toda mutação/consulta passa por Server Action declarada em `presentation/actions/`.
- `useTransition` (ou o hook `useActionState` quando for form direto) marca pendências sem bloquear UI.
- Estado local de UI em `useState`. Estado de servidor é hidratado via props (do Server Component pai) e atualizado via ações.

### PROBLEMA CRÍTICO: Lógica de Negócio no Client Component

**Erro Descoberto:**
Cálculos, validações de domínio e normalização em JSX.

```tsx
// INCORRETO: invariante de domínio no client
const normalizedTags = input
  .split(",")
  .map((t) => t.trim().toLowerCase())
  .filter((t, i, arr) => t && arr.indexOf(t) === i); // dedupe?
if (name.length < 2) throw new Error("Nome curto"); // regra de domínio no client
```

**SOLUÇÃO CORRETA:**

O cliente **apenas coleta** o payload cru. A validação de UX mínima (campo obrigatório) pode acontecer via `required` no input. Tudo mais — trim, lowercase, dedupe, regra de tamanho, regra de formato de email — é responsabilidade da borda da Server Action (`zod`) e do agregado de domínio (`Contact.create` em `src/domains/contacts/domain/contact.entity.ts`).

```tsx
// CORRETO: client só coleta e entrega o payload cru para a Action
const payload = {
  name: form.name.trim(),
  email: form.email.trim() || null,
  phone: form.phone.trim() || null,
  company: form.company.trim() || null,
  tags: parseTags(form.tagsInput), // split só estrutural, sem regra
};
const res = await createContactAction(payload);
if (!res.ok) setError(res.error.message);
```

### REGRA OBRIGATÓRIA: O Cliente é Apresentacional

> **Client components NUNCA executam lógica de negócio. Apenas:**
> - Validam UX mínima (campo obrigatório, formato de email como hint — não como regra)
> - Orquestram chamadas a Server Actions
> - Gerenciam estado de UI (modal aberto, campo focado, loading local)
> - Transformam dados para exibição (formatação)
> - Aplicam **optimistic updates** para UX rápida, com rollback via erro retornado pela Action

Toda regra que envolve integridade dos dados vive:
1. No **schema Zod** no topo da Server Action (borda).
2. No **agregado de domínio** (`Contact.create`, `Contact.update`) — invariantes.
3. No **use-case** em `application/use-cases/` — orquestração.

---

## REGRAS OBRIGATÓRIAS

### REGRA: Consulta de Domínios

> **IA DEVE perguntar o nome do domínio antes de criar qualquer arquivo.**
>
> Pergunta obrigatória: "Qual é o nome do domínio para esta funcionalidade? (Ex: `contacts`, `import-drafts`, `auth`)"

### REGRA: Single Responsibility Components

> **Componentes devem seguir SRP (Single Responsibility Principle), NÃO limite de linhas.**
>
> - Um componente de 400 linhas bem estruturado é melhor que 3 de 150 linhas mal divididos.
> - Pergunte: "Este componente faz mais de uma coisa?" — `contacts-list.tsx` faz uma coisa (listar/filtrar/disparar diálogos). `contact-form-dialog.tsx` faz uma coisa (formulário de contato). Eles estão no mesmo diretório porque compõem uma feature.
> - Limite de 250-300 linhas é indicador, não regra rígida.

### REGRA: Co-localização em `src/app/<rota>/components/`

> **Componentes de client específicos de uma rota vivem em `src/app/<rota>/components/`**, não em `src/domains/<feat>/presentation/`.
>
> - `src/domains/<feat>/presentation/actions/*.actions.ts` → Server Actions (única coisa de presentation que fica no domínio).
> - `src/app/<rota>/page.tsx` → Server Component que busca dados iniciais e renderiza o client component.
> - `src/app/<rota>/components/<feature>.tsx` → Client Components que consomem as actions.
>
> Exemplo real no repo:
> - `src/domains/contacts/presentation/actions/contact.actions.ts` (server)
> - `src/app/contacts/page.tsx` (server)
> - `src/app/contacts/components/contacts-list.tsx` (client)
> - `src/app/contacts/components/contact-form-dialog.tsx` (client)
> - `src/app/contacts/components/delete-confirm-dialog.tsx` (client)
>
> **Por que**: o App Router trata rotas como unidades. Componentes de uma rota não são reutilizados entre rotas (se forem, promova para `src/components/`). Isso evita a tentação de compartilhar componentes entre bounded contexts distintos.

### REGRA: Testes Cypress-First

> **Priorize Cypress E2E. Unit tests apenas para helpers complexos (mappers, validators de domínio, VOs).**
>
> - 90% E2E (Cypress, em `cypress/e2e/`)
> - 10% Unit
> - NUNCA testar "passou parâmetro X para Y"

### REGRA: Nunca Exibir Erros Crus do Servidor

> **Sempre mapear erros em mensagens amigáveis em português.**
>
> - Errors de domínio implementam `code` em SCREAMING_SNAKE (`CONTACT_NOT_FOUND`, `VALIDATION_ERROR`, `UNAUTHENTICATED`, `INTERNAL_ERROR`).
> - A Action retorna `ActionResult<T> = { ok: true; data: T } | { ok: false; error: { code, message, field? } }`.
> - O cliente consome `res.error.message` e só usa `res.error.code` se precisar de comportamento diferenciado.

### REGRA: Reuse antes de Criar

> **Antes de criar qualquer componente, hook, action ou util, procure um que já existe.**
>
> - Input de formulário? Ver o `<Field>` local em `contact-form-dialog.tsx`.
> - Dialog? `<dialog>` HTML nativo + `showModal()`. Não importe biblioteca de modal.
> - Tags pill, botões amber, cards `bg-zinc-900/50`? Repetir as classes Tailwind já em uso em `contacts-list.tsx`.
> - Confirmação destrutiva? Copiar o padrão de `delete-confirm-dialog.tsx`.

### REGRA: Sem Libs de Forms, Sem Libs de State

> **Forms são controlados com `useState`. Submissão via `<form onSubmit>` + Server Action. Ponto.**
>
> - Nada de `react-hook-form`, `formik`, `zod-react-hook-form`.
> - Nada de Redux, Zustand, Jotai, XState.
> - Estado efêmero: `useState`. Pendência de servidor: `useTransition`. Form submit state: `useActionState` quando for um form puro; `useState` + `useTransition` quando tiver optimistic update.
>
> O Zod vive na borda da **Action**, não no client.

### REGRA: Sem Design System Externo

> **UI é HTML nativo + Tailwind v4. Não importe `shadcn/ui`, `radix`, `mui`, `chakra`, `headless-ui`.**
>
> Paleta fixa do repo:
> - Background: `bg-zinc-950`, `bg-zinc-900`, `bg-zinc-900/50`
> - Borders: `border-zinc-800`, `border-zinc-800/60`
> - Text: `text-zinc-100`, `text-zinc-300`, `text-zinc-400`, `text-zinc-500`
> - Accent: `bg-amber-500`, `text-amber-400`, `hover:bg-amber-400`
> - Destrutivo: `text-red-400`, `border-red-500/30`, `bg-red-500/10`, `text-red-300`
> - Focus ring: `focus:ring-2 focus:ring-amber-500/60` (ou `focus:ring-amber-500/20` suave)
>
> Tokens Tailwind v4 vêm de `@theme` inline em `src/app/globals.css`. Não há `tailwind.config.js` nem `tailwind.config.ts`.

---

## 1. Premissas e Filosofia

### 1.1 Filosofia DDD no Cliente

DDD no cliente **não é igual ao backend**. O cliente é apresentação, mas ainda se beneficia de:

1. **Bounded Contexts**: Separar domínios de negócio (`contacts`, `import-drafts`, `auth`).
2. **Ubiquitous Language**: Código reflete terminologia do negócio (Contact, não "User"; ImportDraft, não "Upload").
3. **Value Objects quando valem a pena**: Encapsular regras de formatação/validação de UX que se repetem.
4. **Separation of Concerns**: Domain (invariantes) ≠ Application (use-cases) ≠ Infrastructure (Prisma) ≠ Presentation (Server Actions + Client Components).

### 1.2 Premissas Técnicas

- **Runtime de dados**: Server Actions (chamadas diretas, sem `/api/*` handlers intermediários).
- **Persistência**: Prisma + Postgres, singleton em `src/lib/prisma.ts`.
- **Auth**: Auth.js v5 (Credentials provider). `auth()` em `src/lib/auth/auth.ts` retorna a sessão; checagem de `session.user.id` é obrigatória no topo de toda Action.
- **Cliente**: TypeScript, React 19, Next.js 16 (App Router), Tailwind v4.
- **State Management**: `useState` local, `useTransition` para pendências de servidor, Context API **apenas** para estado de UI global (tema, idioma, toast stack) — não existe caso atual no repo que justifique Context.
- **Forms**: `useState` controlado + `<form onSubmit>` + Server Action. Zod vive na borda da Action.
- **Testes**: Cypress E2E (em `cypress/e2e/`), unit tests apenas para utilities.

### 1.3 Arquitetura Híbrida

```
+-------------------------------------------------------------+
|                 Presentation Layer (UI)                     |
|  +-------------------------------------------------------+  |
|  |              Infrastructure Layer                     |  |
|  |  +-------------------------------------------------+  |  |
|  |  |           Application Layer                     |  |  |
|  |  |  +-------------------------------------------+  |  |  |
|  |  |  |         Domain Layer                      |  |  |  |
|  |  |  |  - Entities (Contact)                     |  |  |  |
|  |  |  |  - Value Objects (opcional)               |  |  |  |
|  |  |  |  - Typed Errors (ContactValidationError)  |  |  |  |
|  |  |  |  - Types (ContactProps)                   |  |  |  |
|  |  |  +-------------------------------------------+  |  |  |
|  |  |  - Use Cases (CreateContactUseCase, ...)       |  |  |
|  |  |  - Services (ContactService - opcional)        |  |  |
|  |  |  - Ports (ContactRepository interface)         |  |  |
|  |  +-------------------------------------------------+  |  |
|  |  - Prisma Repositories                                |  |
|  |  - Mappers (Prisma row <-> Domain Entity)             |  |
|  +-------------------------------------------------------+  |
|  - Server Actions (borda Zod + auth)                        |
|  - Server Components (page.tsx, shells)                     |
|  - Client Components (interatividade)                      |
+-------------------------------------------------------------+
```

**Regra de Dependência**: Presentation → Infrastructure → Application → Domain (e nunca o contrário).

---

## 2. Conceitos Fundamentais de DDD no Cliente

### 2.1 Domain Layer no Cliente

**Definição**: Invariantes do modelo e tipos, sem dependências externas. Roda no servidor (dentro de Server Actions e use-cases), mas os **tipos** são importados também pelo client.

**O que vive aqui** (veja `src/domains/contacts/domain/`):
- **Entities** (`contact.entity.ts`) — agregados com invariantes.
- **Errors tipados** (`contact-errors.ts`) — `ContactValidationError`, `ContactNotFoundError`, com `code` SCREAMING_SNAKE.
- **Types de domínio** (`contact.types.ts`) — `ContactProps`, `CreateContactInput`, `UpdateContactInput`. Esses **podem** e **devem** ser importados pelo client.
- Value Objects quando justificado (ex.: `MoneyVO`, `EmailVO`).

**O que NÃO vive aqui**:
- Prisma, Server Actions, React, JSX.
- Componentes, hooks.
- `next/*`.

**Exemplo concreto** (`src/domains/contacts/domain/contact.entity.ts`):

```typescript
export class Contact {
  private constructor(private props: ContactProps) {}

  static create(input: CreateContactInput & { id: string; now?: Date }): Contact {
    assertName(input.name);
    assertEmail(input.email ?? null);
    const now = input.now ?? new Date();
    return new Contact({
      id: input.id,
      userId: input.userId,
      name: input.name.trim(),
      email: input.email?.trim() || null,
      phone: input.phone?.trim() || null,
      company: input.company?.trim() || null,
      tags: normalizeTags(input.tags),
      createdAt: now,
      updatedAt: now,
    });
  }

  static fromPersistence(props: ContactProps): Contact {
    return new Contact({ ...props });
  }

  update(input: UpdateContactInput): void {
    if (input.name !== undefined) { assertName(input.name); this.props.name = input.name.trim(); }
    if (input.email !== undefined) { assertEmail(input.email); this.props.email = input.email?.trim() || null; }
    // ...
    this.props.updatedAt = new Date();
  }

  // getters + toJSON()
}
```

Observe:
- `private constructor` + factory estática (`create`, `fromPersistence`). Nunca `new Contact(...)` fora da classe.
- `create` valida invariantes, normaliza (trim, dedupe de tags), aplica `updatedAt`.
- `fromPersistence` existe para hidratar do Prisma sem revalidar (dados já passaram pelo agregado no passado).
- `toJSON()` é o que atravessa o "fio" (Server Action → client). Retorna `ContactProps`, não a instância.

### 2.2 Value Objects (Cliente)

**Quando criar**:
- Formatação complexa reutilizada (moeda, data, telefone).
- Validação de UX reutilizada em mais de um form.
- Encapsular comportamento de apresentação que tem regra.

**Quando NÃO criar**:
- Se é usado em um único lugar, deixe inline.
- Se não tem regra (só um `toLowerCase()`), não justifica classe.

**Template**:

```typescript
// domain/value-objects/[value-object].vo.ts
export class ValueObjectVO {
  private constructor(private readonly value: string) {}

  static create(value: string): ValueObjectVO {
    if (!value || value.trim().length === 0) {
      throw new Error("Valor inválido.");
    }
    return new ValueObjectVO(value.trim());
  }

  format(): string {
    return this.value;
  }

  getValue(): string {
    return this.value;
  }
}
```

**Exemplo: EmailVO**:

```typescript
export class EmailVO {
  private constructor(private readonly value: string) {}

  static create(email: string): EmailVO {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!re.test(email)) throw new Error("Email inválido.");
    return new EmailVO(email.toLowerCase().trim());
  }

  format(): string { return this.value; }
  getDomain(): string { return this.value.split("@")[1]; }
  getValue(): string { return this.value; }
}
```

> No domínio `contacts` atual, a regra de email é simples e vive em `assertEmail()` dentro da entity — não justificou um VO. **Não crie VO especulativo**.

### 2.3 Entities vs Props vs Input

**No cliente deste repo:**

| Tipo | Propósito | Onde vive | Exemplo |
|------|-----------|-----------|---------|
| **Prisma row** | Linha bruta do banco (snake/camel do Prisma) | `node_modules/@prisma/client` | `ContactRow` implícita |
| **Domain Entity** | Agregado rico com invariantes | `domain/entities/` | `Contact` |
| **Props (DTO serializável)** | Dados que atravessam o Action → client | `domain/types.ts` | `ContactProps` |
| **Input** | Shape de criação/atualização | `domain/types.ts` | `CreateContactInput`, `UpdateContactInput` |

**Fluxo de Dados (leitura):**

```
Postgres → Prisma row → Mapper (prismaRowToDomain) → Contact (entity) → contact.toJSON() → ContactProps → client
```

**Fluxo de Dados (escrita):**

```
client form payload → Server Action → Zod parse → Use Case → Contact.create(...) → Repository.save(contact) → Prisma
```

**Regra**: ao atravessar a fronteira Action → client, sempre retorne **Props serializáveis** (não instâncias de classe). Instâncias perdem métodos ao serem serializadas pelo React Server Component boundary.

### 2.4 Bounded Contexts

**Como organizar**:

```
src/domains/
├── contacts/           # Bounded Context: CRUD de contatos
├── import-drafts/      # Bounded Context: rascunhos de importação
├── auth/               # Bounded Context: Autenticação (se aplicável)
└── shared/             # Shared Kernel (mínimo possível)
```

**Regras**:
- Cada domínio é independente.
- Comunicação entre domínios via **types compartilhados** em `shared/` ou via **eventos** (se necessário).
- `contacts` **não** importa de `import-drafts` diretamente.

---

## 3. Estrutura do Projeto (DDD Híbrido)

### 3.1 As Quatro Camadas

#### Domain Layer

**Responsabilidade**: Invariantes do modelo.

**Contém**:
- Entities (com `private constructor` + factories estáticas)
- Value Objects
- Errors tipados (com `code` SCREAMING_SNAKE)
- Types (`Props`, `Input`, `Filter`)

**NÃO contém**:
- Prisma
- React / JSX
- `next/*`
- Fetch / IO

#### Application Layer

**Responsabilidade**: Orquestração.

**Contém**:
- Use Cases (`CreateContactUseCase`, `UpdateContactUseCase`, `ListContactsUseCase`, ...) — um por operação de negócio.
- Services (opcional, como fachada que agrupa use-cases — ver `ContactService` em `src/domains/contacts/application/services/contact.service.ts`).
- Ports (interfaces): `ContactRepository` em `application/ports/contact.repository.ts`.

**NÃO contém**:
- Components, hooks, JSX.
- Prisma direto (usa a interface `ContactRepository`).

#### Infrastructure Layer

**Responsabilidade**: Implementações técnicas.

**Contém**:
- Prisma repositories (`PrismaContactRepository` em `src/domains/contacts/infrastructure/prisma-contact.repository.ts`).
- Mappers (Prisma row ↔ Domain Entity) em `infrastructure/mappers/`.

**NÃO contém**:
- Components, hooks, Server Actions.

#### Presentation Layer

**Responsabilidade**: Exposição ao cliente.

**Contém**:
- **Server Actions** em `presentation/actions/*.actions.ts` (única coisa de presentation **dentro** do domínio).
- Optionally: `presentation/components/` se o componente for realmente genérico e compartilhado entre rotas (raro).

**O que fica FORA do domínio (em `src/app/<rota>/`)**:
- `page.tsx` (Server Component)
- `layout.tsx`
- `components/*.tsx` (Client Components específicos da rota)

---

### 3.2 Estrutura de Pastas Padrão

```
src/domains/<domain>/
│
├── domain/                                  # Invariantes
│   ├── <entity>.entity.ts                   # Agregado (ex: contact.entity.ts)
│   ├── <entity>-errors.ts                   # Erros tipados
│   ├── <entity>.types.ts                    # Props, Input, Filter
│   └── value-objects/                       # Opcional
│       └── <vo>.vo.ts
│
├── application/                             # Orquestração
│   ├── use-cases/
│   │   ├── create-<entity>.use-case.ts
│   │   ├── update-<entity>.use-case.ts
│   │   ├── delete-<entity>.use-case.ts
│   │   ├── get-<entity>.use-case.ts
│   │   └── list-<entities>.use-case.ts
│   ├── services/
│   │   └── <entity>.service.ts              # Fachada que agrupa use-cases
│   └── ports/
│       └── <entity>.repository.ts           # Interface do repositório
│
├── infrastructure/                          # Implementação técnica
│   ├── prisma-<entity>.repository.ts        # Implementa a interface
│   └── mappers/
│       └── <entity>.mapper.ts               # Prisma row <-> Domain
│
├── presentation/                            # Borda exposta ao cliente
│   └── actions/
│       └── <entity>.actions.ts              # Server Actions ("use server")
│
└── index.ts                                 # Public API (opcional)
```

E o que fica em `src/app/`:

```
src/app/<rota>/
├── page.tsx                                 # Server Component (fetch inicial)
├── layout.tsx                               # Layout da rota
└── components/
    ├── <feature>-list.tsx                   # Client Component (lista + filtros)
    ├── <feature>-form-dialog.tsx            # Client Component (form em <dialog>)
    └── delete-confirm-dialog.tsx            # Client Component (confirmação)
```

Exemplo real (contacts):

```
src/domains/contacts/
├── domain/
│   ├── contact.entity.ts
│   ├── contact-errors.ts
│   └── contact.types.ts
├── application/
│   ├── use-cases/
│   │   ├── create-contact.use-case.ts
│   │   ├── update-contact.use-case.ts
│   │   ├── delete-contact.use-case.ts
│   │   ├── get-contact.use-case.ts
│   │   └── list-contacts.use-case.ts
│   ├── services/
│   │   └── contact.service.ts
│   └── ports/
│       └── contact.repository.ts
├── infrastructure/
│   ├── prisma-contact.repository.ts
│   └── mappers/
│       └── contact.mapper.ts
├── presentation/
│   └── actions/
│       └── contact.actions.ts
└── index.ts

src/app/contacts/
├── page.tsx
├── layout.tsx
└── components/
    ├── contacts-list.tsx
    ├── contact-form-dialog.tsx
    └── delete-confirm-dialog.tsx
```

---

### 3.2.1 Por que NÃO Feature Slicing dentro de `presentation/`

Em guides mais antigos, a `presentation/` foi organizada por "features" (`features/builder/`, `features/list/`, `features/preview/`). **Aqui não**. Razões:

1. **App Router faz o slicing por rota automaticamente.** `src/app/contacts/` já é a feature. Não há ganho em duplicar a divisão dentro de `src/domains/`.
2. **Server Actions são a única API pública de presentation.** Os client components ficam em `src/app/<rota>/components/` porque são ligados à rota, não ao domínio.
3. **Evita imports cruzados.** Client em `src/app/A/` não importa nada de `src/app/B/`. Se precisa, sobe para `src/components/`.

Se um domínio crescer ao ponto de ter múltiplos sub-contextos (`contacts/list`, `contacts/import-wizard`, `contacts/analytics`), cada um vira uma **rota distinta** em `src/app/contacts/<sub-rota>/` com seu próprio `components/`.

---

### 3.3 Regras de Dependência entre Camadas

```
Presentation (actions + client components)
      ↓ pode importar
Infrastructure (Prisma repositories, mappers)
      ↓ pode importar
Application (use-cases, services, ports)
      ↓ pode importar
Domain (entities, types, errors, VOs)
      ↓ depende de
NADA (exceto TS stdlib)
```

**Regras Específicas**:

| Camada | PODE Importar | NÃO PODE Importar |
|--------|----------------|--------------------|
| **Domain** | Nada | Application, Infrastructure, Presentation, React, Prisma |
| **Application** | Domain | Infrastructure, Presentation, React |
| **Infrastructure** | Application, Domain, Prisma | Presentation, React |
| **Presentation (Server Actions)** | Application, Domain, Infrastructure (para instanciar repository) | React direto (actions não têm UI) |
| **Client Components (`src/app/*/components/`)** | Types de Domain, Server Actions | Prisma, Application direto, Infrastructure |

**Exemplo de Violação**:

```tsx
// PROIBIDO: Client component importando Prisma
"use client";
import { prisma } from "@/lib/prisma";

// PROIBIDO: Client component importando use-case direto
"use client";
import { CreateContactUseCase } from "@/domains/contacts/application/use-cases/create-contact.use-case";

// CORRETO: Client component chama Server Action
"use client";
import { createContactAction } from "@/domains/contacts/presentation/actions/contact.actions";
```

---

## 4. Ports e Adapters (Cliente)

### 4.1 Inbound Ports (Server Actions como Interfaces)

**Conceito**: Server Actions são a **única porta de entrada** entre cliente e servidor. Substituem o que seria um hook `useQuery`/`useMutation` em stacks com Apollo.

**Contrato uniforme** — toda Action retorna:

```typescript
export type ActionError = {
  code: string;       // SCREAMING_SNAKE: UNAUTHENTICATED, VALIDATION_ERROR, CONTACT_NOT_FOUND, INTERNAL_ERROR
  message: string;    // Mensagem em pt-BR pronta para UI
  field?: string;     // Campo do form, se aplicável
};

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError };
```

**Template de Server Action** (padrão real de `src/domains/contacts/presentation/actions/contact.actions.ts`):

```typescript
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { auth } from "@/lib/auth/auth";
import { ContactService } from "@/domains/contacts/application/services/contact.service";
import {
  ContactNotFoundError,
  ContactValidationError,
} from "@/domains/contacts/domain/contact-errors";
import type { ContactProps } from "@/domains/contacts/domain/contact.types";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";

export type ActionError = { code: string; message: string; field?: string };
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError };

function buildService(): ContactService {
  return new ContactService(new PrismaContactRepository());
}

async function requireUserId(): Promise<
  { ok: true; userId: string } | { ok: false; error: ActionError }
> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, error: { code: "UNAUTHENTICATED", message: "Sessão expirada." } };
  }
  return { ok: true, userId: session.user.id };
}

function toActionError(err: unknown): ActionError {
  if (err instanceof ContactValidationError) {
    return { code: err.code, message: err.message, field: err.field };
  }
  if (err instanceof ContactNotFoundError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof z.ZodError) {
    const issue = err.issues[0];
    return {
      code: "VALIDATION_ERROR",
      message: issue?.message ?? "Entrada inválida.",
      field: issue?.path[0] ? String(issue.path[0]) : undefined,
    };
  }
  console.error("[contact.actions] unexpected error:", err);
  return { code: "INTERNAL_ERROR", message: "Erro interno. Tente novamente." };
}

const createInputSchema = z.object({
  name: z.string({ required_error: "Nome é obrigatório." }).min(2).max(120),
  email: z.string().email("Email inválido.").optional().nullable()
    .or(z.literal("").transform(() => null)),
  phone: z.string().max(40).optional().nullable(),
  company: z.string().max(120).optional().nullable(),
  tags: z.array(z.string()).optional(),
});

export async function createContactAction(
  input: z.infer<typeof createInputSchema>,
): Promise<ActionResult<ContactProps>> {
  const authed = await requireUserId();
  if (!authed.ok) return authed;
  try {
    const parsed = createInputSchema.parse(input);
    const service = buildService();
    const contact = await service.create.execute({
      userId: authed.userId,
      ...parsed,
    });
    revalidatePath("/contacts");
    return { ok: true, data: contact.toJSON() };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
}
```

**Princípios da Action**:

1. **`"use server"` no topo**. Sempre.
2. **Auth primeiro**: `requireUserId()` no primeiro statement. Zero trust.
3. **Zod parse logo depois**. Toda entrada do cliente é `unknown` até o `parse`.
4. **Instancia o service/use-case com repo concreto**. A Action é o composition root para aquela operação.
5. **`revalidatePath()` após mutação** para invalidar o cache do Server Component que listou os dados.
6. **Retorna `ActionResult<T>`** — nunca joga exceção. Exceções são convertidas para `error.code/message` via `toActionError`.
7. **Sempre retorna Props serializáveis** (`contact.toJSON()`), nunca instâncias de classe.

### 4.2 Outbound Ports (Repository Interfaces)

**Template** (em `application/ports/contact.repository.ts`):

```typescript
import type { Contact } from "@/domains/contacts/domain/contact.entity";
import type { ContactFilters } from "@/domains/contacts/domain/contact.types";

export interface ContactRepository {
  save(contact: Contact): Promise<void>;
  findById(userId: string, id: string): Promise<Contact | null>;
  list(userId: string, filters?: ContactFilters): Promise<Contact[]>;
  delete(userId: string, id: string): Promise<void>;
}
```

Observações:
- Assinaturas retornam/aceitam **Entity**, não Prisma row.
- `userId` é argumento obrigatório em operações que tocam dados do usuário — multi-tenancy por design.

### 4.3 Adapters (Prisma Repositories)

**Template** (em `infrastructure/prisma-<entity>.repository.ts`):

```typescript
import { prisma } from "@/lib/prisma";
import { Contact } from "@/domains/contacts/domain/contact.entity";
import type { ContactRepository } from "@/domains/contacts/application/ports/contact.repository";
import type { ContactFilters } from "@/domains/contacts/domain/contact.types";
import { prismaRowToContact, contactToPrismaData } from "./mappers/contact.mapper";

export class PrismaContactRepository implements ContactRepository {
  async save(contact: Contact): Promise<void> {
    const data = contactToPrismaData(contact);
    await prisma.contact.upsert({
      where: { id: contact.id },
      create: data,
      update: data,
    });
  }

  async findById(userId: string, id: string): Promise<Contact | null> {
    const row = await prisma.contact.findFirst({ where: { id, userId } });
    return row ? prismaRowToContact(row) : null;
  }

  async list(userId: string, filters?: ContactFilters): Promise<Contact[]> {
    const where = { userId, /* ... apply filters.search, filters.tag ... */ };
    const rows = await prisma.contact.findMany({ where, orderBy: { updatedAt: "desc" } });
    return rows.map(prismaRowToContact);
  }

  async delete(userId: string, id: string): Promise<void> {
    await prisma.contact.deleteMany({ where: { id, userId } });
  }
}
```

Notas:
- `prisma` é singleton em `src/lib/prisma.ts` — nunca `new PrismaClient()` em qualquer outro lugar.
- `userId` sempre no `where`. Sem isso, o multi-tenant vaza.
- Mapper ida e volta garante que o domain não conhece nomes de colunas do Prisma.

---

## 5. Naming Conventions

### 5.1 Banco / Prisma

- **Models**: `Contact`, `User`, `ImportDraft` (PascalCase no schema, singular).
- **Colunas**: camelCase (padrão Prisma TS): `userId`, `createdAt`, `updatedAt`.
- **IDs**: `id` (string, UUID ou CUID).

### 5.2 TypeScript/React (camelCase/PascalCase)

- **Components**: `ContactsList`, `ContactFormDialog`, `DeleteConfirmDialog`.
- **Hooks**: `useContactsData`, `useContactForm` (se existirem — atualmente o repo não tem hooks customizados para contacts porque `useState` + `useTransition` inline são suficientes).
- **Services**: `ContactService`.
- **Value Objects**: `MoneyVO`, `EmailVO`.
- **Entities**: `Contact`.
- **Use Cases**: `CreateContactUseCase`, `UpdateContactUseCase`, `DeleteContactUseCase`, `GetContactUseCase`, `ListContactsUseCase`.
- **Repositories**: `PrismaContactRepository` (classe). `ContactRepository` (interface/port — sem sufixo).
- **Actions**: `createContactAction`, `updateContactAction`, `deleteContactAction`, `searchContactsAction`. Sufixo `Action`.

### 5.3 Arquivos

- **Entity**: `<entity>.entity.ts` (ex.: `contact.entity.ts`).
- **Types**: `<entity>.types.ts`.
- **Errors**: `<entity>-errors.ts`.
- **Value Object**: `<vo>.vo.ts`.
- **Use Case**: `<action>-<entity>.use-case.ts` (ex.: `create-contact.use-case.ts`).
- **Service**: `<entity>.service.ts`.
- **Repository Port**: `<entity>.repository.ts`.
- **Repository Adapter**: `prisma-<entity>.repository.ts`.
- **Mapper**: `<entity>.mapper.ts`.
- **Server Actions**: `<entity>.actions.ts`.
- **Client Components**: kebab-case `contacts-list.tsx`, `contact-form-dialog.tsx`, `delete-confirm-dialog.tsx`. **Não use PascalCase no nome do arquivo** para seguir o padrão do repo.
- **Pages/Layouts**: `page.tsx`, `layout.tsx` (padrão Next.js).

### 5.4 Códigos de Erro

- **Formato**: `SCREAMING_SNAKE`.
- **Escopo**: sem prefixo de domínio quando óbvio pelo contexto, com prefixo quando ambíguo.
  - `VALIDATION_ERROR`, `UNAUTHENTICATED`, `INTERNAL_ERROR` — genéricos.
  - `CONTACT_NOT_FOUND`, `CONTACT_DUPLICATE_EMAIL` — específicos.

---

## 6. Camadas da Arquitetura

### 6.1 Domain Layer (Invariantes e Tipos)

**Template de Entity** (siga `contact.entity.ts`):

```typescript
import { <Entity>ValidationError } from "./<entity>-errors";
import type {
  <Entity>Props,
  Create<Entity>Input,
  Update<Entity>Input,
} from "./<entity>.types";

function assertSomething(value: string): void {
  if (/* invariant violated */) {
    throw new <Entity>ValidationError("Mensagem pt-BR.", "fieldName");
  }
}

export class <Entity> {
  private constructor(private props: <Entity>Props) {}

  static create(input: Create<Entity>Input & { id: string; now?: Date }): <Entity> {
    assertSomething(input.field);
    const now = input.now ?? new Date();
    return new <Entity>({
      id: input.id,
      userId: input.userId,
      // ... todos os campos
      createdAt: now,
      updatedAt: now,
    });
  }

  static fromPersistence(props: <Entity>Props): <Entity> {
    return new <Entity>({ ...props });
  }

  update(input: Update<Entity>Input): void {
    // atualize apenas campos definidos; revalide invariantes
    this.props.updatedAt = new Date();
  }

  // getters públicos
  get id(): string { return this.props.id; }

  toJSON(): <Entity>Props {
    return { ...this.props };
  }
}
```

**Template de Typed Error** (siga `contact-errors.ts`):

```typescript
export class <Entity>ValidationError extends Error {
  readonly code = "VALIDATION_ERROR";
  constructor(message: string, public readonly field?: string) {
    super(message);
    this.name = "<Entity>ValidationError";
  }
}

export class <Entity>NotFoundError extends Error {
  readonly code = "<ENTITY>_NOT_FOUND";
  constructor(id: string) {
    super(`<Entity> não encontrado: ${id}`);
    this.name = "<Entity>NotFoundError";
  }
}
```

**Template de Types** (siga `contact.types.ts`):

```typescript
export type <Entity>Props = {
  id: string;
  userId: string;
  // ... campos escalares
  createdAt: Date;
  updatedAt: Date;
};

export type Create<Entity>Input = {
  userId: string;
  // ... campos obrigatórios/opcionais
};

export type Update<Entity>Input = {
  // ... todos os campos opcionais
};

export type <Entity>Filters = {
  search?: string;
  // ... filtros adicionais
};
```

### 6.2 Application Layer (Use Cases e Services)

**Template de Use Case**:

```typescript
// application/use-cases/create-<entity>.use-case.ts
import { randomUUID } from "node:crypto";
import type { ContactRepository } from "../ports/contact.repository";
import { Contact } from "@/domains/contacts/domain/contact.entity";
import type { CreateContactInput } from "@/domains/contacts/domain/contact.types";

export class CreateContactUseCase {
  constructor(private readonly repo: ContactRepository) {}

  async execute(input: CreateContactInput): Promise<Contact> {
    const contact = Contact.create({ ...input, id: randomUUID() });
    await this.repo.save(contact);
    return contact;
  }
}
```

**Template de Service** (fachada — siga `contact.service.ts`):

```typescript
// application/services/<entity>.service.ts
import type { ContactRepository } from "../ports/contact.repository";
import { CreateContactUseCase } from "../use-cases/create-contact.use-case";
import { UpdateContactUseCase } from "../use-cases/update-contact.use-case";
import { DeleteContactUseCase } from "../use-cases/delete-contact.use-case";
import { GetContactUseCase } from "../use-cases/get-contact.use-case";
import { ListContactsUseCase } from "../use-cases/list-contacts.use-case";

export class ContactService {
  readonly create: CreateContactUseCase;
  readonly update: UpdateContactUseCase;
  readonly delete: DeleteContactUseCase;
  readonly get: GetContactUseCase;
  readonly list: ListContactsUseCase;

  constructor(repo: ContactRepository) {
    this.create = new CreateContactUseCase(repo);
    this.update = new UpdateContactUseCase(repo);
    this.delete = new DeleteContactUseCase(repo);
    this.get = new GetContactUseCase(repo);
    this.list = new ListContactsUseCase(repo);
  }
}
```

> Services aqui são **apenas fachada composicional**. Zero lógica. Se você sentir a tentação de colocar lógica no Service, ela pertence a um Use Case novo ou ao domínio.

### 6.3 Infrastructure Layer (Prisma, Mappers)

**Template de Mapper**:

```typescript
// infrastructure/mappers/<entity>.mapper.ts
import type { Contact as ContactRow } from "@prisma/client";
import { Contact } from "@/domains/contacts/domain/contact.entity";

export function prismaRowToContact(row: ContactRow): Contact {
  return Contact.fromPersistence({
    id: row.id,
    userId: row.userId,
    name: row.name,
    email: row.email,
    phone: row.phone,
    company: row.company,
    tags: row.tags,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export function contactToPrismaData(contact: Contact) {
  return {
    id: contact.id,
    userId: contact.userId,
    name: contact.name,
    email: contact.email,
    phone: contact.phone,
    company: contact.company,
    tags: [...contact.tags],
    createdAt: contact.createdAt,
    updatedAt: contact.updatedAt,
  };
}
```

### 6.4 Presentation Layer (Server Actions, Components)

#### 6.4.1 Server Component (shell da rota)

**Template** (`src/app/contacts/page.tsx`):

```tsx
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { ContactService } from "@/domains/contacts/application/services/contact.service";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";
import { ContactsList } from "./components/contacts-list";

export default async function ContactsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const service = new ContactService(new PrismaContactRepository());
  const contacts = await service.list.execute({ userId: session.user.id });

  return (
    <ContactsList initialContacts={contacts.map((c) => c.toJSON())} />
  );
}
```

**Princípios**:
- Server Component busca dados iniciais (SSR) e passa como **Props serializáveis** para o Client Component.
- `redirect('/login')` quando não autenticado — nunca renderize página sem sessão.
- Não marque `"use client"` aqui. Jamais.

#### 6.4.2 Client Component Presentacional

**Template de Componente "Dumb"** — exibe dados, recebe callbacks:

```tsx
// src/app/contacts/components/contact-card.tsx  (exemplo hipotético)
"use client";

import type { ContactProps } from "@/domains/contacts/domain/contact.types";

type Props = {
  contact: ContactProps;
  onEdit: (c: ContactProps) => void;
  onDelete: (c: ContactProps) => void;
};

export function ContactCard({ contact, onEdit, onDelete }: Props) {
  return (
    <li className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium">{contact.name}</p>
          {contact.company ? (
            <p className="text-xs text-zinc-500">{contact.company}</p>
          ) : null}
        </div>
        <div className="flex gap-2 text-xs">
          <button
            type="button"
            onClick={() => onEdit(contact)}
            className="text-zinc-400 hover:text-amber-400"
          >
            Editar
          </button>
          <button
            type="button"
            onClick={() => onDelete(contact)}
            className="text-zinc-400 hover:text-red-400"
          >
            Excluir
          </button>
        </div>
      </div>
    </li>
  );
}
```

#### 6.4.3 Client Container (orquestrador)

**Template** — siga `src/app/contacts/components/contacts-list.tsx`. Características:

- `"use client"` no topo.
- Recebe `initialContacts` como prop (hidratação do Server Component).
- `useState` para estado local (lista mutável, filtros, modal aberto).
- `useTransition` para operações de servidor sem bloquear UI.
- `useEffect` com debounce para busca incremental.
- Callbacks `handleOptimisticCreate/Update/Delete` mutam o `useState` **antes** da confirmação do servidor.
- Diálogos filhos (`ContactFormDialog`, `DeleteConfirmDialog`) recebem callbacks de mutação.

```tsx
"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import type { ContactProps } from "@/domains/contacts/domain/contact.types";
import { searchContactsAction } from "@/domains/contacts/presentation/actions/contact.actions";
import { ContactFormDialog } from "./contact-form-dialog";
import { DeleteConfirmDialog } from "./delete-confirm-dialog";

type Props = { initialContacts: ContactProps[] };

export function ContactsList({ initialContacts }: Props) {
  const [contacts, setContacts] = useState<ContactProps[]>(initialContacts);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ContactProps | null>(null);
  const [deleting, setDeleting] = useState<ContactProps | null>(null);

  // Debounced search + tag fetch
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
      {/* header, busca, tags, lista, diálogos — ver arquivo real */}
    </div>
  );
}
```

#### 6.4.4 Client Form Dialog (siga `contact-form-dialog.tsx`)

Padrão:
- `<dialog>` HTML nativo, ref controlado via `useEffect` (`el.showModal()` / `el.close()`).
- Estado do form em `useState<FormState>` controlado.
- Submit via `<form onSubmit>` assíncrono.
- **Optimistic update** chamado **antes** da Action quando for update (para UX instantânea).
- Em caso de erro: preserva modal aberto, exibe `error.message` num `<div role="alert">`.

```tsx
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
  return input.split(",").map((t) => t.trim()).filter(Boolean);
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
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError(null);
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

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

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
          ...payload,
          updatedAt: new Date(),
        };
        onOptimisticUpdate(optimistic);
        const res = await updateContactAction({ id: editing.id, ...payload });
        if (!res.ok) { setError(res.error.message); setSubmitting(false); return; }
        onOptimisticUpdate(res.data);
      } else {
        const res = await createContactAction(payload);
        if (!res.ok) { setError(res.error.message); setSubmitting(false); return; }
        onOptimisticCreate(res.data);
      }
      setSubmitting(false);
      onClose();
    } catch (err) {
      console.error(err);
      setError("Erro inesperado.");
      setSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      className="rounded-xl border border-zinc-800 bg-zinc-900 text-zinc-100 shadow-2xl w-full max-w-lg"
    >
      <form onSubmit={handleSubmit}>
        {/* header / fields / footer — ver arquivo real */}
      </form>
    </dialog>
  );
}
```

**Observações críticas sobre o `<dialog>` HTML nativo**:
- `showModal()` é o método que ativa o backdrop + captura de foco.
- `el.open` é a prop booleana nativa — use para evitar chamar `showModal()` duas vezes.
- `onClose` é o evento nativo (disparado quando o usuário faz ESC). Ligue-o ao `onClose` prop para sincronizar o estado de abertura externo.
- Para fechamento via botão, chame `onClose()` — o `useEffect` vai chamar `el.close()`.

#### 6.4.5 Field component inline

Se o form tem 3+ inputs com o mesmo layout, faça um `<Field>` inline **no mesmo arquivo** (como em `contact-form-dialog.tsx`). Não crie `src/components/ui/Field.tsx` genérico até ter 2+ arquivos usando. Reutilize antes de generalizar.

```tsx
type FieldProps = {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
  hint?: string;
};

function Field({ label, value, onChange, type, required, placeholder, hint }: FieldProps) {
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
        className="w-full rounded-md bg-zinc-950 border border-zinc-800 px-3 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/60 focus:ring-2 focus:ring-amber-500/20 transition"
      />
    </label>
  );
}
```

---

## 7. State Management Strategy

### 7.1 Tipos de Estado

#### 1. Server State (hidratado via Server Component + atualizado via Server Actions)

**Quando**: Dados vêm do banco.

**Padrão**: O Server Component (`page.tsx`) busca os dados iniciais. Passa como prop `initialX` para o Client Component. O Client guarda em `useState` e atualiza via Server Action (com optimistic update quando aplicável).

```tsx
// Server
export default async function Page() {
  const items = await service.list.execute({ userId });
  return <ItemsList initialItems={items.map((x) => x.toJSON())} />;
}

// Client
"use client";
export function ItemsList({ initialItems }: { initialItems: ItemProps[] }) {
  const [items, setItems] = useState(initialItems);
  const [isPending, startTransition] = useTransition();
  // ...
}
```

**Princípios**:
- Server Component faz o **fetch inicial** (SSR, cacheável).
- `revalidatePath('/route')` na Action invalida o cache do Server Component para a próxima navegação.
- Client Component mantém uma **cópia local** para optimistic updates imediatos.
- `useTransition` marca pendência sem bloquear input.
- NUNCA `React Query`, `SWR`, `Apollo`, `Zustand` para server state. A combinação `Server Component (initial) + useState (local) + Server Actions (mutate) + revalidatePath` cobre 100% dos casos deste repo.

#### 2. Local State (useState/useReducer)

**Quando**: Estado efêmero de componente.

```tsx
// Modal aberto/fechado
const [formOpen, setFormOpen] = useState(false);

// Campo de formulário
const [search, setSearch] = useState("");

// Item sendo editado
const [editing, setEditing] = useState<ContactProps | null>(null);
```

`useReducer` só entra em cena quando o state tem 4+ transições relacionadas. Até lá, `useState` é suficiente.

#### 3. Global UI State (Context API)

**Quando**: Estado compartilhado entre múltiplos componentes que não é fetched do servidor.

Exemplos legítimos: tema, idioma, toast stack, usuário autenticado (se precisar no client).

**Atualmente o repo não tem Context API para nada.** Se precisar adicionar:

```tsx
// src/lib/context/theme-context.tsx
"use client";
import { createContext, useContext, type ReactNode } from "react";

const ThemeContext = createContext<"dark">("dark");

export function ThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value="dark">{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
```

#### 4. Sem state management externo

Não há lugar no repo para Redux, Zustand, Jotai, Recoil, XState. Se você acha que precisa de um, pare e pergunte se não dá pra resolver com `useState` no container + Server Action + `revalidatePath`.

### 7.2 Anti-patterns

```tsx
// PROIBIDO: buscar dados do cliente com fetch('/api/...')
// (Não existe /api/*; tudo é Server Action.)
"use client";
useEffect(() => {
  fetch("/api/contacts").then((r) => r.json()).then(setContacts); // NÃO
}, []);

// PROIBIDO: instanciar repositório no cliente
"use client";
const repo = new PrismaContactRepository(); // NUNCA

// PROIBIDO: duplicar estado server sem refetch strategy
"use client";
const [contacts, setContacts] = useState<ContactProps[]>([]);
useEffect(() => {
  // Sem hidratação via Server Component inicial, usuário vê lista vazia até o fetch.
}, []);

// CORRETO: hidrata via prop do Server Component, mantém em useState, atualiza via Action
"use client";
export function ContactsList({ initialContacts }: { initialContacts: ContactProps[] }) {
  const [contacts, setContacts] = useState(initialContacts);
  // mutations via Server Actions com optimistic update
}
```

### 7.3 Optimistic Updates

Padrão do repo — siga `contact-form-dialog.tsx` e `delete-confirm-dialog.tsx`:

1. **Antes** de chamar a Action, atualize o state local com o valor esperado.
2. Chame a Action.
3. Se `res.ok`:
   - Para create: substitua o item otimista (se usou placeholder) ou simplesmente aceite `res.data` como fonte da verdade.
   - Para update: `onOptimisticUpdate(res.data)` — o servidor devolve o shape final (com `updatedAt` real, campos normalizados).
   - Para delete: mantenha removido.
4. Se `res.ok === false`:
   - Mostre `res.error.message` num `<div role="alert">`.
   - **Rollback** (ideal): restaure o state pré-otimístico.
   - **Workshop-grade** (como no `contact-form-dialog.tsx`): mantenha o optimistic UI mas surface o erro — o próximo `searchContactsAction` vai reconciliar.

> Quando a lista é a fonte da verdade e ela refaz fetch em qualquer interação (como `useEffect` debounced em `contacts-list.tsx`), o rollback fica "de graça" pelo próximo fetch.

---

## 8. Error Handling

### 8.1 Mapeamento de Erros

**REGRA CRÍTICA**: Nunca exibir erros crus do Prisma ou stack traces.

Estratégia em 3 camadas:

1. **Domain** lança erros tipados com `code`:
   ```typescript
   throw new ContactValidationError("Nome deve ter pelo menos 2 caracteres.", "name");
   throw new ContactNotFoundError(id);
   ```

2. **Server Action** converte com `toActionError`:
   ```typescript
   function toActionError(err: unknown): ActionError {
     if (err instanceof ContactValidationError) {
       return { code: err.code, message: err.message, field: err.field };
     }
     if (err instanceof ContactNotFoundError) {
       return { code: err.code, message: err.message };
     }
     if (err instanceof z.ZodError) {
       const issue = err.issues[0];
       return {
         code: "VALIDATION_ERROR",
         message: issue?.message ?? "Entrada inválida.",
         field: issue?.path[0] ? String(issue.path[0]) : undefined,
       };
     }
     console.error("[contact.actions] unexpected error:", err);
     return { code: "INTERNAL_ERROR", message: "Erro interno. Tente novamente." };
   }
   ```

3. **Client** exibe `res.error.message` (já em pt-BR) e opcionalmente usa `res.error.code` para comportamento específico (ex.: redirect em `UNAUTHENTICATED`).

### 8.2 Quando o erro deve parar a UI

- `VALIDATION_ERROR` com `field` → destacar o campo, exibir mensagem inline.
- `UNAUTHENTICATED` → `router.push('/login')`.
- `CONTACT_NOT_FOUND` (404 lógico) → mensagem "Item não encontrado, talvez tenha sido excluído."
- `INTERNAL_ERROR` → toast genérico "Erro interno. Tente novamente."

### 8.3 Error Boundaries

Para erros de render (não de Action), use `error.tsx` do App Router por rota:

```tsx
// src/app/contacts/error.tsx
"use client";

import { useEffect } from "react";

export default function ContactsError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[contacts] render error:", error);
  }, [error]);

  return (
    <div className="rounded-md border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
      <p className="font-medium">Algo deu errado.</p>
      <p className="text-red-300/80 mt-1">Tente novamente.</p>
      <button
        type="button"
        onClick={reset}
        className="mt-3 rounded-md bg-red-500/20 hover:bg-red-500/30 px-3 py-1.5 text-xs"
      >
        Recarregar
      </button>
    </div>
  );
}
```

---

## 9. Server Actions Integration

### 9.1 Composition Root

Cada Action é seu próprio composition root. **Não** há container de DI global. **Não** há Context Provider injetando services.

```typescript
function buildService(): ContactService {
  return new ContactService(new PrismaContactRepository());
}
```

Isso é intencional:
- Testabilidade: em testes E2E você usa o banco real (Postgres de teste). Em testes unitários de use-case você passa um fake `ContactRepository` direto no construtor.
- Simplicidade: sem mágica de "onde o service vem?"
- Cold-start: Server Actions são edge-friendly; construir uma classe por request é O(1) e trivial.

### 9.2 Caching & Revalidation

- **`revalidatePath('/contacts')`** após mutação: invalida o cache do Server Component daquela rota.
- **`revalidateTag('contacts')`** se você usar `fetch` com `next: { tags: [...] }` — não é o caso aqui (usamos Prisma direto, não `fetch`).
- Queries de busca (`searchContactsAction`) NÃO precisam de `revalidatePath` porque retornam dados direto ao cliente, e o cliente seta o `useState` com `res.data`.

### 9.3 Zod no Limite

Toda entrada de Action é parseada por Zod **antes** de chegar no use-case. O schema do Zod deve:
- Ter mensagens em pt-BR.
- Refletir os limites do agregado (ex.: `max(120)` para `name` se o agregado valida 120).
- Coagir `""` em `null` onde aplicável (ver o `.or(z.literal("").transform(() => null))`).

O Zod na borda **não substitui** o assert do agregado — é uma segunda camada de defesa e uma maneira de coletar a primeira mensagem de erro clara para o usuário.

### 9.4 Tipagem da Action

Use `z.infer<typeof schema>` como tipo do parâmetro:

```typescript
export async function createContactAction(
  input: z.infer<typeof createInputSchema>,
): Promise<ActionResult<ContactProps>> { /* ... */ }
```

Isso garante que o tipo exportado da Action já reflita o schema. O client importa a Action e o TS infere automaticamente.

### 9.5 Rate limiting / idempotency

Não aplicável a este repo hoje. Se precisar adicionar (ex.: upload de import draft), envolva com um wrapper `withRateLimit` na Action. Não faça middleware global de rota para isso — mantenha na Action.

---

## 10. Performance e Otimização

### 10.1 Server vs Client Components

Regra de ouro: **client só quando precisa de interatividade**.

```tsx
// Server Component (default, sem "use client")
// Pode: fazer fetch, acessar Prisma, chamar auth(), renderizar JSX.
// Não pode: usar hooks, onClick, state.
export default async function ContactsPage() {
  const session = await auth();
  const contacts = await service.list.execute({ userId: session!.user.id });
  return <ContactsList initialContacts={contacts.map((c) => c.toJSON())} />;
}

// Client Component (marcado com "use client")
// Pode: hooks, state, event handlers.
// Não pode: async function body, acessar Prisma.
"use client";
export function ContactsList({ initialContacts }: Props) {
  const [contacts, setContacts] = useState(initialContacts);
  // ...
}
```

### 10.2 Boundaries

- Um arquivo marcado `"use client"` marca **todo o módulo** e tudo que ele importa transitivamente como cliente.
- Quer manter um server component dentro de uma árvore client? Passe como `children` prop do client component (não importe diretamente).

### 10.3 Otimizações pontuais

```tsx
// Lazy loading de componentes pesados
import { lazy, Suspense } from "react";
const HeavyChart = lazy(() => import("./heavy-chart"));

<Suspense fallback={<ChartSkeleton />}>
  <HeavyChart />
</Suspense>

// Memoização quando a child re-renderiza demais
import { memo, useMemo } from "react";
export const ContactCard = memo(({ contact }: Props) => {
  const tagsLabel = useMemo(() => contact.tags.join(" · "), [contact.tags]);
  return <div>{tagsLabel}</div>;
});
```

> Não memoize especulativamente. Meça com React DevTools primeiro.

### 10.4 Debounce para buscas

O padrão está em `contacts-list.tsx`: `setTimeout` de 300ms envolvendo `startTransition(async ...)`. Não importe lodash.debounce para isso.

---

## 11. Estratégia de Testes (Cypress-First)

### 11.1 Pirâmide Invertida

```
        /\
       /  \      Unit (10%)
      /    \     - Mappers
     /      \    - Entities (invariantes)
    /--------\   - Value Objects
   /          \
  /    E2E     \ E2E (90%)
 /   (Cypress)  \ - Fluxos completos em cypress/e2e/
/ --------------  - Criar, editar, excluir, buscar
```

### 11.2 Quando Escrever Unit Tests

**APENAS para**:
- Entities — teste os invariantes (`Contact.create` com nome curto lança `ContactValidationError`).
- Value Objects complexos.
- Mappers (row → entity preserva todos os campos; entity → data idem).
- Use cases com lógica não-trivial (composição de outras operações, regras de ordenação, etc.).

**NUNCA para**:
- "Passou parâmetro X para Y" — teste de implementação.
- Componentes React — E2E cobre isso.
- Server Actions diretamente — E2E cobre isso via browser.

### 11.3 Template Cypress E2E

Veja `ai/how-to-create-an-e2e.md` para o workflow completo e obrigatório. Exemplo:

```typescript
// cypress/e2e/contacts.cy.ts
describe("Contacts Flow", () => {
  beforeEach(() => {
    cy.login(); // Custom command definido em cypress/support/commands.ts
    cy.visit("/contacts");
  });

  it("creates a contact successfully", () => {
    cy.get('[data-testid="create-contact-button"]').click();
    cy.get('[data-testid="contact-form-name"]').type("Maria Silva");
    cy.get('[data-testid="contact-form-email"]').type("maria@acme.com");
    cy.get('[data-testid="contact-form-submit"]').click();

    cy.contains("Maria Silva").should("be.visible");
    cy.contains("maria@acme.com").should("be.visible");
  });

  it("shows validation error for name too short", () => {
    cy.get('[data-testid="create-contact-button"]').click();
    cy.get('[data-testid="contact-form-name"]').type("A");
    cy.get('[data-testid="contact-form-submit"]').click();

    cy.contains("Nome deve ter pelo menos 2 caracteres.").should("be.visible");
  });

  it("filters by tag", () => {
    cy.contains("#premium").click();
    cy.get("ul li").each(($li) => cy.wrap($li).should("contain.text", "#premium"));
  });
});
```

### 11.4 Template Unit (Entity)

```typescript
// src/domains/contacts/domain/__tests__/contact.entity.test.ts
import { describe, it, expect } from "vitest";
import { Contact } from "../contact.entity";
import { ContactValidationError } from "../contact-errors";

describe("Contact.create", () => {
  const base = { id: "c-1", userId: "u-1", now: new Date("2026-01-01T00:00:00Z") };

  it("creates a valid contact", () => {
    const c = Contact.create({ ...base, name: "Ana" });
    expect(c.name).toBe("Ana");
    expect(c.tags).toEqual([]);
  });

  it("throws for name too short", () => {
    expect(() => Contact.create({ ...base, name: "A" })).toThrow(ContactValidationError);
  });

  it("normalizes tags (trim, lowercase, dedupe)", () => {
    const c = Contact.create({ ...base, name: "Ana", tags: ["Premium", "premium", " VIP "] });
    expect(c.tags).toEqual(["premium", "vip"]);
  });

  it("throws for invalid email", () => {
    expect(() => Contact.create({ ...base, name: "Ana", email: "not-an-email" }))
      .toThrow(ContactValidationError);
  });
});
```

### 11.5 Data-testid conventions

- Lista: `data-testid="<entity>-list"` no container, `data-testid="<entity>-item-<id>"` nos items.
- Form: `data-testid="<entity>-form-<field>"` nos inputs, `data-testid="<entity>-form-submit"` no botão.
- Action buttons: `data-testid="<action>-<entity>-button"` (`create-contact-button`, `edit-contact-button`).

---

## 12. Acessibilidade

### 12.1 Checklist Obrigatório

- **Dialogs**: use `<dialog>` HTML nativo com `showModal()` — ele gerencia foco e backdrop automaticamente.
- **Form labels**: `<label>` envolvendo o `<input>` (padrão do `<Field>` inline no repo). Zero casos de `<input>` sem label.
- **Botões**: `type="button"` explícito em tudo que não submete form. `type="submit"` só no botão de submissão.
- **aria-label** para botões-ícone (se adicionar).
- **role="alert"** em mensagens de erro dinâmicas (já usado em `contact-form-dialog.tsx`).
- **Foco visível**: classes `focus:outline-none focus:ring-2 focus:ring-amber-500/60` (Tailwind v4 trata `:focus-visible` automaticamente).

### 12.2 Exemplo

```tsx
<article aria-labelledby={`contact-${contact.id}-title`}>
  <h3 id={`contact-${contact.id}-title`}>{contact.name}</h3>

  <button
    type="button"
    onClick={() => onEdit(contact)}
    aria-label={`Editar ${contact.name}`}
    className="text-zinc-400 hover:text-amber-400"
  >
    Editar
  </button>
</article>
```

### 12.3 Teclado

- `ESC` em `<dialog>` fecha automaticamente (evento `close` dispara).
- `Tab` dentro do dialog fica preso naturalmente pelo browser.
- Enter em form submete — garanta que o botão primário tenha `type="submit"`.

---

## 13. Migration Guide

### 13.1 De Estrutura Plana para DDD

**Antes**:

```
src/app/contacts/
├── page.tsx
├── actions.ts          # Server Actions + Prisma direto
└── components/
    ├── list.tsx
    └── form.tsx
```

**Depois**:

```
src/domains/contacts/
├── domain/
│   ├── contact.entity.ts
│   ├── contact-errors.ts
│   └── contact.types.ts
├── application/
│   ├── use-cases/*.use-case.ts
│   ├── services/contact.service.ts
│   └── ports/contact.repository.ts
├── infrastructure/
│   ├── prisma-contact.repository.ts
│   └── mappers/contact.mapper.ts
└── presentation/
    └── actions/contact.actions.ts

src/app/contacts/
├── page.tsx            # Server Component (fica aqui, não migra)
└── components/
    ├── contacts-list.tsx
    ├── contact-form-dialog.tsx
    └── delete-confirm-dialog.tsx
```

**Passos**:

1. Criar `src/domains/<domain>/domain/` com entity, types, errors.
2. Criar `src/domains/<domain>/application/ports/<entity>.repository.ts` (interface).
3. Criar `src/domains/<domain>/application/use-cases/<action>-<entity>.use-case.ts` para cada operação.
4. Criar `src/domains/<domain>/application/services/<entity>.service.ts` como fachada.
5. Criar `src/domains/<domain>/infrastructure/prisma-<entity>.repository.ts` implementando o port.
6. Criar `src/domains/<domain>/infrastructure/mappers/<entity>.mapper.ts`.
7. Criar `src/domains/<domain>/presentation/actions/<entity>.actions.ts` com Zod + auth + `ActionResult<T>`.
8. Atualizar `src/app/<rota>/page.tsx` para Server Component que busca via service.
9. Refatorar client components em `src/app/<rota>/components/` para chamar as actions.
10. Rodar `npm run build` (serve como type-check) e corrigir imports.
11. Escrever E2E em `cypress/e2e/<domain>.cy.ts`.

---

## Resumo Executivo

### Regras de Ouro

1. **Cliente é Apresentacional** — zero lógica de negócio; coleta payload e chama Server Action.
2. **Domain existe** — entities com invariantes, errors tipados, types compartilhados.
3. **Server Actions são a porta única** — não há `/api/*`, não há Apollo, não há REST manual.
4. **Services agrupam use-cases** — fachadas sem lógica; composition root é a própria Action.
5. **Prisma fica trancada na Infrastructure** — cliente nunca importa `@/lib/prisma`.
6. **Co-localização em `src/app/<rota>/components/`** — client components ficam junto da rota que os usa; o domínio expõe só `actions/`.
7. **Optimistic Updates via `useState` + `useTransition`** — sem libs de state server.
8. **Forms com `useState` controlado + `<form onSubmit>` + Zod na Action** — sem react-hook-form.
9. **UI em HTML nativo + Tailwind v4** — `<dialog>`, `<form>`, `<input>`, classes zinc/amber do repo. Sem shadcn/ui.
10. **Erros sempre mapeados** — `ActionResult<T>` com `error.code` SCREAMING_SNAKE e `error.message` em pt-BR.
11. **Testes Cypress-First** — 90% E2E em `cypress/e2e/`, 10% unit para entity/mapper/VO.
12. **SRP > Limite de Linhas** — um componente de 250 linhas que faz uma coisa vence 3 de 80 mal divididos.
13. **Reuse antes de Criar** — olhe `contacts` primeiro. Todo padrão útil já está lá.
14. **Consultar Domínios** — IA nunca assume nomes.

### Referências Vivas no Repo

| Precisa de exemplo de... | Olhe em... |
|---------------------------|------------|
| Entity com invariantes | `src/domains/contacts/domain/contact.entity.ts` |
| Errors tipados | `src/domains/contacts/domain/contact-errors.ts` |
| Types de domínio | `src/domains/contacts/domain/contact.types.ts` |
| Use case | `src/domains/contacts/application/use-cases/create-contact.use-case.ts` |
| Service fachada | `src/domains/contacts/application/services/contact.service.ts` |
| Repository port | `src/domains/contacts/application/ports/contact.repository.ts` |
| Prisma repository | `src/domains/contacts/infrastructure/prisma-contact.repository.ts` |
| Mapper | `src/domains/contacts/infrastructure/mappers/contact.mapper.ts` |
| Server Actions | `src/domains/contacts/presentation/actions/contact.actions.ts` |
| Server Component shell | `src/app/contacts/page.tsx` |
| Client container com optimistic | `src/app/contacts/components/contacts-list.tsx` |
| Client form dialog (nativo) | `src/app/contacts/components/contact-form-dialog.tsx` |
| Client confirm dialog (nativo) | `src/app/contacts/components/delete-confirm-dialog.tsx` |
| Auth helper | `src/lib/auth/auth.ts` |
| Prisma singleton | `src/lib/prisma.ts` |

---

**Última Atualização**: 2026-04-23
**Versão**: 3.0.0 (Server Actions + Prisma + Tailwind v4, adaptado do guide original)
**Escopo**: Cliente (components, containers, hooks, forms, UI state). O guide de servidor é responsabilidade de outro documento.
