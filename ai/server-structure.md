# Regras de Arquitetura DDD para Projetos Next.js App Router com Prisma, Server Actions e Auth.js - Versão 3.0

## DOCUMENTO DESTINADO À INSTRUÇÃO DE IA

Este documento define as regras **OBRIGATÓRIAS** para IA implementar, modificar e manter o servidor deste repositório (Workshop Challenge) usando Domain-Driven Design (DDD). As regras são prescritivas, mas incluem justificativas curtas e cenários de ajuste para flexibilidade. A arquitetura utiliza **Next.js 16 App Router + Server Actions**, **Prisma (exclusivamente PostgreSQL)**, **Auth.js v5** (Credentials provider) e **Zod** nas bordas, implementando **DDD Híbrido** com separação clara entre Domain, Application e Infrastructure layers dentro de cada domínio em `src/domains/<feat>/`.

> **IMPORTANTE**: IA NUNCA deve assumir ou inventar implementações sem consultar. Sempre seguir os templates e padrões definidos, mapeando camelCase (código/Prisma) de forma consistente entre borda, domínio e persistência.

---

## Índice

### Parte I: Fundamentos DDD

1. [Premissas e Filosofia](#1-premissas-e-filosofia)
2. [Conceitos Fundamentais de DDD](#2-conceitos-fundamentais-de-ddd)
   - 2.1 Entities vs Value Objects
   - 2.2 Aggregates e Aggregate Roots
   - 2.3 Domain Events (uso moderado)
   - 2.4 Bounded Contexts
   - 2.5 Ubiquitous Language
3. [Estrutura do Projeto (DDD Híbrido)](#3-estrutura-do-projeto-ddd-híbrido)
   - 3.1 As Quatro Camadas (server + client)
   - 3.2 Estrutura de Pastas Padrão
   - 3.3 Regras de Dependência entre Camadas
4. [Ports e Adapters (Hexagonal Architecture)](#4-ports-e-adapters-hexagonal-architecture)
   - 4.1 Inbound Ports (Use Case Interfaces)
   - 4.2 Outbound Ports (Repository Interfaces)
   - 4.3 Adapters (Implementações)

### Parte II: Implementação Técnica

5. [Naming Conventions](#5-naming-conventions)
6. [Camadas da Arquitetura](#6-camadas-da-arquitetura)
   - 6.1 Domain Layer (Core Business Logic)
   - 6.2 Application Layer (Orchestration)
   - 6.3 Infrastructure Layer (Technical Implementations)
   - 6.4 Presentation Layer (Server Actions)
7. [Server Actions e Error Handling Tipado](#7-server-actions-e-error-handling-tipado)
8. [Sistema de Erros Customizados](#8-sistema-de-erros-customizados)
9. [Autenticação e Autorização](#9-autenticação-e-autorização)
10. [Validação com Zod](#10-validação-com-zod)

### Parte III: Qualidade e Operações

11. [Observabilidade e Logging](#11-observabilidade-e-logging)
12. [Estratégia de Testes](#12-estratégia-de-testes)
13. [Escalabilidade](#13-escalabilidade)
14. [Migration Guide](#14-migration-guide)

### Parte IV: Regras Críticas

- [Problemas Críticos e Soluções](#problemas-críticos-e-soluções)
- [Regras Obrigatórias](#regras-obrigatórias)

---

## Problemas Críticos e Soluções

### PROBLEMA CRÍTICO: Passar entidade de domínio para Client Component

**Erro comum:**
Retornar diretamente a instância de `Contact` (classe de domínio) da Server Action, esperando que o client use getters. Como classes não são serializáveis entre o server e o client do Next.js, o client recebe apenas um objeto plano sem métodos.

**Problema:**

- Server Actions **só podem retornar dados serializáveis** (plain objects, primitives, Date, Map, Set etc.).
- Getters de classe somem durante a serialização.
- Client quebra silenciosamente ao chamar `contact.tags` esperando `readonly string[]`.

**SOLUÇÃO CORRETA:**

1. Sempre retornar o shape **plano** (`ContactProps`) a partir do método `toJSON()` da entidade.
2. Definir o contrato de retorno como `ActionResult<ContactProps>` (ou array disso), nunca `ActionResult<Contact>`.
3. Se o client precisa de comportamento, ele chama de volta uma Server Action — o domínio fica no servidor.

```ts
// INCORRETO: retorna classe (métodos perdidos no wire)
return { ok: true, data: contact };

// CORRETO: retorna shape plano e serializável
return { ok: true, data: contact.toJSON() };
```

### REGRA OBRIGATÓRIA: Plain Data na Borda

> **NUNCA retorne instâncias de classes de domínio (Entity, VO, Aggregate) de uma Server Action.** Sempre use um mapper (`entity.toJSON()`) ou um DTO de saída declarado na `application/dto/`. O cliente deve receber apenas tipos derivados de `ContactProps`/`z.infer<...>`.

---

### ERRO: Códigos de Erro Genéricos por Domínio

**Problema:**

- Criar um union tipo `ContactErrorCode` com todos os códigos que todas as actions do domínio podem retornar.
- Reutilizar o mesmo tipo de erro em `createContactAction`, `updateContactAction`, `deleteContactAction` sem distinção.

**Por que é ruim:**

- **Acoplamento Forte**: o client do `createContactAction` passa a conhecer códigos que só fazem sentido no `deleteContactAction`.
- **Manutenção Difícil**: o enum cresce indefinidamente e acumula códigos mortos.
- **Violação do Princípio de Responsabilidade Única**: o tipo de erro tem múltiplas razões para mudar.

**SOLUÇÃO CORRETA: Erros Específicos por Server Action**

Prefira classes de erro específicas por caso de uso, todas estendendo `Error` e expondo `static readonly code` em **SCREAMING_SNAKE_CASE**. O contrato `ActionResult<T>` normaliza para `{ code, message, field? }` na saída.

```ts
// src/domains/contacts/domain/contact-errors.ts
export class ContactValidationError extends Error {
  static readonly code = "CONTACT_VALIDATION_ERROR";
  readonly code = ContactValidationError.code;
  readonly field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.name = "ContactValidationError";
    this.field = field;
  }
}

export class ContactNotFoundError extends Error {
  static readonly code = "CONTACT_NOT_FOUND";
  readonly code = ContactNotFoundError.code;

  constructor(id: string) {
    super(`Contato ${id} não encontrado.`);
    this.name = "ContactNotFoundError";
  }
}
```

### REGRA OBRIGATÓRIA: Erros Granulares

> **Cada Server Action deve mapear apenas os erros que ela de fato pode emitir.** Não construa um super-union que some todos os códigos do domínio.

---

## REGRAS OBRIGATÓRIAS

### REGRA: Timezone Consistency

> **Todos os campos `DateTime` no Prisma Schema devem ser `DateTime` padrão do Postgres; no domínio, sempre trafegar como `Date` JavaScript. Nunca armazene timestamps como string.**

Como o Postgres já aplica timezone UTC no driver do Prisma, mantenha os campos simples. Se precisar de precisão explícita, use `@db.Timestamptz(3)`.

```prisma
model Contact {
  id        String   @id @default(cuid())
  userId    String
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}
```

### REGRA: Campos de Auditoria

> **Toda entidade relevante de negócio deve ter `userId` (owner, se for por usuário) ou `companyId` (se houver multi-tenant), além de `createdAt` e `updatedAt`.** Campos de "quem editou" (`updatedById`) são opcionais; se presentes, devem ser preenchidos a partir do `session.user.id` na Server Action, nunca de args do cliente.

```prisma
model Contact {
  id        String   @id @default(cuid())
  userId    String
  // ... campos de negócio
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
}
```

### REGRA: Revalidação do Cache em Mutations

> **Toda Server Action que muda estado DEVE chamar `revalidatePath` (ou `revalidateTag`) para os caminhos afetados antes de retornar o resultado.** Caso contrário, páginas renderizadas com o cache do App Router continuarão exibindo dados desatualizados.

```ts
"use server";
import { revalidatePath } from "next/cache";

export async function createContactAction(input: Input): Promise<ActionResult<ContactProps>> {
  // ... auth + parse + use case
  revalidatePath("/contacts");
  return { ok: true, data: contact.toJSON() };
}
```

### REGRA: Permissões / Ownership por Domínio

> **Toda query ou mutation DEVE filtrar por `userId` vindo da sessão autenticada (`auth()`). NUNCA aceite `userId` como argumento do cliente.**

**Por quê:**

- **Segurança**: o usuário não pode manipular o owner no client.
- **Isolamento**: garante que um usuário só veja/edite os próprios registros.
- **DX**: o client não precisa se preocupar com o dono dos recursos.
- **Source of Truth**: `auth()` é a única fonte confiável.

**Implementação Obrigatória:**

```ts
// CORRETO: userId vem da sessão
export async function listContactsAction(
  input: z.infer<typeof searchInputSchema>,
): Promise<ActionResult<ContactProps[]>> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, error: { code: "UNAUTHENTICATED", message: "Sessão expirada." } };
  }
  const userId = session.user.id;
  const service = new ContactService(new PrismaContactRepository());
  const contacts = await service.list.execute({ userId, filters: input });
  return { ok: true, data: contacts.map((c) => c.toJSON()) };
}

// INCORRETO: userId nos args (VULNERABILIDADE!)
export async function listContactsAction(
  input: { userId: string; search?: string }, // NUNCA fazer isso
) {
  // Um usuário malicioso pode pedir contatos de outro user.
}
```

**Fluxo Correto:**

```
1. Usuário faz login via Auth.js (Credentials provider)
2. Cookie de sessão é emitido
3. Server Action chama auth() → retorna Session | null
4. Server Action extrai user.id da session
5. Use Case filtra por user.id → garante isolamento
```

**Checklist de Code Review:**

1. Existe algum input do client com `userId`/`companyId`? → **REJEITAR PR**
2. A action chama `auth()` na primeira linha útil? → **APROVAR**
3. Use Cases filtram por `userId`? → **APROVAR**
4. Queries Prisma incluem `where: { userId }`? → **APROVAR**

### REGRA: Server-Only no Domínio e Infra

> **Arquivos em `domain/`, `application/` e `infrastructure/` NUNCA devem ser importados por Client Components.** Server Actions (`"use server"`) são o único portal autorizado entre UI e domínio. Em caso de dúvida, use `import "server-only";` no topo do módulo.

### REGRA: Idempotência em Mutations

> **Mutations que podem ser re-executadas (ex.: double-click, retry de rede) devem ser idempotentes.** Para toggles/favoritar, use `upsert` com unique compound. Para criar recursos sensíveis, aceite uma `idempotencyKey` opcional no input e guarde-a junto ao registro.

### REGRA: Um Caso de Uso = Um Arquivo

> **Cada ação de negócio vive em seu próprio arquivo em `application/use-cases/<action>-<entity>.use-case.ts`.** Nunca empilhe múltiplos casos de uso em um único arquivo "service". O service apenas agrega os use cases.

---

## 1. Premissas e Filosofia

### 1.1 Filosofia DDD

Domain-Driven Design (DDD) não é apenas uma arquitetura de pastas — é uma abordagem para modelar software complexo focando no domínio de negócio. Os princípios fundamentais são:

1. **Foco no Core Domain**: A lógica de negócio é o coração do sistema.
2. **Ubiquitous Language**: Código reflete a linguagem do negócio.
3. **Bounded Contexts**: Limites explícitos entre diferentes domínios.
4. **Strategic Design**: Separação entre o que é crítico e o que é suporte.

### 1.2 Premissas Técnicas

- **Banco de dados**: Exclusivamente PostgreSQL (via Prisma). Queries e índices podem usar features específicas do Postgres (`gin`, `array_contains`, `citext` etc.).
- **Runtime**: Next.js 16 App Router, Node runtime (não Edge para código que toca Prisma).
- **Auth**: Auth.js v5 com Credentials provider, sessão via cookie httpOnly. `auth()` é importado de `src/lib/auth/auth.ts`.
- **Validação**: Zod na borda das Server Actions (input) e opcionalmente em use cases críticos (defesa em profundidade).
- **Convenções**:
  - **Código TypeScript**: PascalCase para classes, camelCase para métodos/variáveis.
  - **Banco de dados**: camelCase (convenção deste repo; Prisma mapeia 1:1).
  - **Erros**: códigos em SCREAMING_SNAKE_CASE.

### 1.3 Arquitetura Híbrida

Este guia utiliza uma **Arquitetura DDD Híbrida** que combina:

- **Layered Architecture** (Eric Evans): separação clara entre Domain, Application, Infrastructure e Presentation.
- **Hexagonal Architecture** (Ports & Adapters): interfaces explícitas para isolar o core.
- **Clean Architecture**: dependências apontam sempre para dentro (Domain é o centro).

```
┌───────────────────────────────────────────────────────────────┐
│                     Presentation Layer                        │
│  (Server Actions, React Server Components, Client Components) │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │                 Infrastructure Layer                    │  │
│  │  (Prisma Repositories, Mappers, External Adapters)      │  │
│  │  ┌───────────────────────────────────────────────────┐  │  │
│  │  │             Application Layer                     │  │  │
│  │  │  (Use Cases, Ports, DTOs, Services)               │  │  │
│  │  │  ┌─────────────────────────────────────────────┐  │  │  │
│  │  │  │          Domain Layer                       │  │  │  │
│  │  │  │  - Entities                                 │  │  │  │
│  │  │  │  - Value Objects                            │  │  │  │
│  │  │  │  - Aggregates                               │  │  │  │
│  │  │  │  - Domain Errors                            │  │  │  │
│  │  │  │  - Domain Services                          │  │  │  │
│  │  │  └─────────────────────────────────────────────┘  │  │  │
│  │  └───────────────────────────────────────────────────┘  │  │
│  └─────────────────────────────────────────────────────────┘  │
└───────────────────────────────────────────────────────────────┘
```

**Regra de Dependência**: Cada camada só pode depender de camadas mais internas. Domain não depende de nada. Presentation consome Application (via Server Actions que instanciam o service). Infrastructure implementa as ports que Application declara.

---

## 2. Conceitos Fundamentais de DDD

### 2.1 Entities vs Value Objects

#### Entities

**Definição**: Objetos com identidade única que persiste ao longo do tempo, mesmo que seus atributos mudem.

**Características**:

- Possuem ID único (primary key).
- Mutáveis (podem ter seus atributos alterados através de métodos de negócio).
- Identidade definida pelo ID, não pelos atributos.
- Persistidas no banco de dados.

**Quando usar**:

- Quando o objeto precisa ser rastreado ao longo do tempo.
- Quando dois objetos com mesmos atributos são diferentes se têm IDs diferentes.
- Quando o objeto tem ciclo de vida (criação, atualização, exclusão).

**Template (Prisma + Domain)**:

```prisma
// prisma/schema.prisma
model Contact {
  id        String   @id @default(cuid())
  userId    String
  name      String
  email     String?
  phone     String?
  company   String?
  tags      String[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt])
  @@index([userId, email])
}
```

```ts
// src/domains/contacts/domain/contact.entity.ts
export class Contact {
  private constructor(private props: ContactProps) {}

  // Factory method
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

  // Reconstruir do banco
  static fromPersistence(props: ContactProps): Contact {
    return new Contact({ ...props });
  }

  // Business method
  update(input: UpdateContactInput): void {
    if (input.name !== undefined) {
      assertName(input.name);
      this.props.name = input.name.trim();
    }
    // ... demais campos
    this.props.updatedAt = new Date();
  }

  // Getters
  get id(): string { return this.props.id; }
  get userId(): string { return this.props.userId; }
  get name(): string { return this.props.name; }
  // ...

  // Serialização para borda (Server Action → Client)
  toJSON(): ContactProps {
    return { ...this.props, tags: [...this.props.tags] };
  }
}
```

```ts
// src/domains/contacts/domain/contact.types.ts
export type ContactProps = {
  id: string;
  userId: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
};

export type CreateContactInput = {
  userId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  tags?: string[];
};

export type UpdateContactInput = Partial<Omit<CreateContactInput, "userId">>;

export type ListContactsFilters = {
  search?: string;
  tag?: string;
};
```

#### Value Objects

**Definição**: Objetos sem identidade própria, definidos apenas por seus atributos. São imutáveis.

**Características**:

- Sem ID.
- Imutáveis (qualquer alteração cria novo objeto).
- Identidade definida por todos os atributos (dois VOs com mesmos atributos são iguais).
- Geralmente não persistidos isoladamente (embedded em entities).

**Quando usar**:

- Quando o conceito é descritivo e sem identidade própria.
- Quando precisa de validação complexa ou comportamento encapsulado.
- Exemplos comuns: Email, Money, Address, DateRange, Tag.

**Template**:

```ts
// src/domains/contacts/domain/value-objects/email.vo.ts
export class EmailVO {
  private constructor(private readonly value: string) {}

  static create(raw: string): EmailVO {
    const trimmed = raw.trim().toLowerCase();
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!re.test(trimmed)) {
      throw new ContactValidationError("Email inválido.", "email");
    }
    return new EmailVO(trimmed);
  }

  getValue(): string {
    return this.value;
  }

  getDomain(): string {
    return this.value.split("@")[1];
  }

  equals(other: EmailVO): boolean {
    return this.value === other.value;
  }
}
```

**Exemplo: Tag**

```ts
// src/domains/contacts/domain/value-objects/tag.vo.ts
export class TagVO {
  private constructor(private readonly value: string) {}

  static create(raw: string): TagVO {
    const trimmed = raw.trim().toLowerCase();
    if (trimmed.length === 0 || trimmed.length > 32) {
      throw new ContactValidationError("Tag deve ter 1-32 caracteres.", "tags");
    }
    return new TagVO(trimmed);
  }

  getValue(): string {
    return this.value;
  }

  equals(other: TagVO): boolean {
    return this.value === other.value;
  }
}
```

#### Quando Usar Cada Um?

| Critério     | Entity                                 | Value Object               |
| ------------ | -------------------------------------- | -------------------------- |
| Identidade   | Sim (ID único)                         | Não (definido por atributos) |
| Mutabilidade | Mutável (via métodos)                  | Imutável                   |
| Persistência | Tabela própria                         | Embedded ou coluna simples |
| Exemplo      | Contact, User, ImportDraft, Order      | Email, Address, Money, Tag |

---

### 2.2 Aggregates e Aggregate Roots

#### O que são Aggregates?

**Definição**: Um cluster de objetos de domínio (entities e value objects) tratados como uma unidade para mudanças de dados. O Aggregate Root é a entity "pai" que garante consistência.

**Características**:

- **Boundary de Consistência**: regras de negócio são garantidas dentro do aggregate.
- **Transação**: toda alteração no aggregate é uma transação atômica.
- **Acesso Externo**: outros objetos só podem referenciar o Aggregate Root (não entidades filhas).
- **Invariantes**: o Root garante que todas as regras de negócio sejam respeitadas.

**Quando usar**:

- Quando há relações 1:N onde o "N" não faz sentido sem o "1".
- Quando precisa garantir consistência transacional.
- Quando há regras de negócio que envolvem múltiplas entities.

No repo atual, `Contact` é um aggregate root simples (único). O desafio `ImportDraft` é um bom exemplo de aggregate com filhos: `ImportDraft` (root) + `ImportDraftRow` (child).

**Template (Prisma)**:

```prisma
model ImportDraft {
  id        String            @id @default(cuid())
  userId    String
  status    ImportDraftStatus @default(DRAFT)
  createdAt DateTime          @default(now())
  updatedAt DateTime          @updatedAt

  rows ImportDraftRow[]

  @@map("import_drafts")
}

model ImportDraftRow {
  id            String   @id @default(cuid())
  importDraftId String
  payload       Json
  status        String   @default("PENDING")
  createdAt     DateTime @default(now())

  importDraft ImportDraft @relation(fields: [importDraftId], references: [id], onDelete: Cascade)
}
```

```ts
// src/domains/import-drafts/domain/import-draft.aggregate.ts
export class ImportDraft {
  private rows: ImportDraftRow[];

  private constructor(private props: ImportDraftProps, rows: ImportDraftRow[]) {
    this.rows = rows;
    this.validateInvariants();
  }

  static create(input: { id: string; userId: string }): ImportDraft {
    return new ImportDraft(
      {
        id: input.id,
        userId: input.userId,
        status: "DRAFT",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      [],
    );
  }

  static fromPersistence(props: ImportDraftProps, rows: ImportDraftRow[]): ImportDraft {
    return new ImportDraft(props, rows);
  }

  addRow(payload: Record<string, unknown>): void {
    if (this.props.status !== "DRAFT") {
      throw new ImportDraftNotEditableError(this.props.id);
    }
    if (this.rows.length >= MAX_ROWS_PER_DRAFT) {
      throw new ImportDraftRowLimitError(this.props.id, MAX_ROWS_PER_DRAFT);
    }
    const row = ImportDraftRow.create({ importDraftId: this.props.id, payload });
    this.rows.push(row);
    this.props.updatedAt = new Date();
  }

  commit(): void {
    if (this.props.status !== "DRAFT") {
      throw new ImportDraftAlreadyCommittedError(this.props.id);
    }
    if (this.rows.length === 0) {
      throw new ImportDraftEmptyError(this.props.id);
    }
    this.props.status = "COMMITTED";
    this.props.updatedAt = new Date();
  }

  getRows(): readonly ImportDraftRow[] {
    return Object.freeze([...this.rows]);
  }

  private validateInvariants(): void {
    if (this.props.status === "COMMITTED" && this.rows.length === 0) {
      throw new Error("Invariant violation: committed draft without rows.");
    }
  }

  toJSON(): ImportDraftProps & { rows: ImportDraftRowProps[] } {
    return { ...this.props, rows: this.rows.map((r) => r.toJSON()) };
  }
}
```

#### Regras de Ouro para Aggregates

1. **Pequenos Aggregates**: mantenha aggregates pequenos (1 root + poucas entities).
2. **Referências Externas por ID**: outros aggregates devem referenciar apenas o Root ID, não o objeto.
3. **Uma Transação = Um Aggregate**: atualize apenas um aggregate por transação (use `prisma.$transaction` se precisar).
4. **Consistência Eventual entre Aggregates**: se precisa sincronizar aggregates diferentes, faça em etapas explícitas (chamada subsequente a outro use case).

---

### 2.3 Domain Events (uso moderado)

#### O que são Domain Events?

**Definição**: Eventos que representam algo significativo que aconteceu no domínio. São fatos imutáveis do passado.

**Características**:

- **Imutáveis**: uma vez criados, não podem ser alterados.
- **Passado**: nome no passado (ContactCreated, ImportDraftCommitted).
- **Rica em Contexto**: contém toda informação necessária para processamento.

> **Nota para este repo**: Não há um event bus dedicado. Se um caso de uso precisa disparar side effects, faça explicitamente na Server Action (ex.: `revalidatePath`, chamada a outro use case, `fetch` para um webhook). Se o side effect for pesado, documente um TODO para uma fila externa — não invente um event emitter custom.

**Template (opcional, só quando o fato precisa ser auditado/exportado)**:

```ts
// src/domains/contacts/domain/events/contact-created.event.ts
export class ContactCreatedEvent {
  static readonly name = "ContactCreated";
  readonly occurredOn: Date;

  constructor(
    readonly contactId: string,
    readonly userId: string,
  ) {
    this.occurredOn = new Date();
  }
}
```

Na Server Action, simplesmente execute o que seria o "handler":

```ts
export async function createContactAction(input: Input): Promise<ActionResult<ContactProps>> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, error: { code: "UNAUTHENTICATED", message: "Sessão expirada." } };

  const service = new ContactService(new PrismaContactRepository());
  const contact = await service.create.execute({ userId: session.user.id, ...input });

  // "Event handler" inline — síncrono neste repo
  await recordContactCreatedAudit({ contactId: contact.id, userId: session.user.id });
  revalidatePath("/contacts");

  return { ok: true, data: contact.toJSON() };
}
```

---

### 2.4 Bounded Contexts

#### O que são Bounded Contexts?

**Definição**: Limites explícitos onde um modelo de domínio específico é válido. Cada bounded context tem sua própria linguagem ubíqua e modelo.

**Características**:

- **Autonomia**: cada context é independente.
- **Linguagem Própria**: mesma palavra pode ter significado diferente em contexts diferentes.
- **Modelos Diferentes**: a mesma entidade pode ter representações diferentes em contexts diferentes.
- **Integração Explícita**: comunicação entre contexts é via chamadas explícitas de service, não via "reach-in".

**Quando criar um novo Bounded Context (domínio em `src/domains/`)?**

1. **Linguagem diferente**: time/produto usa vocabulário completamente diferente.
2. **Regras de negócio isoladas**: as regras não dependem de outros domínios.
3. **Features separadas**: features independentes (ex.: `contacts/`, `import-drafts/`, `billing/`).

**Template de Estrutura**:

```
src/domains/
├── contacts/                # domínio existente (CRUD)
│   ├── domain/
│   ├── application/
│   ├── infrastructure/
│   ├── presentation/
│   └── index.ts
├── import-drafts/           # domínio do desafio
│   ├── domain/
│   ├── application/
│   ├── infrastructure/
│   └── presentation/
└── _shared/                 # utilidades compartilhadas (evite crescer)
    └── errors/
```

**Comunicação entre Bounded Contexts**:

1. **Shared Kernel**: código compartilhado (mínimo possível, em `src/lib/` ou `src/domains/_shared/`).
2. **Anti-Corruption Layer (ACL)**: adaptador que traduz conceitos de um domínio para outro, quando importar um domínio no outro.
3. **API Explícita**: exporte apenas o `Service` público via `index.ts` do domínio.

**Exemplo de Anti-Corruption Layer**:

```ts
// src/domains/import-drafts/infrastructure/acl/contacts-acl.ts
import { ContactService } from "@/domains/contacts/application/services/contact.service";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";

export class ContactsACL {
  private readonly service = new ContactService(new PrismaContactRepository());

  // Traduz um row do import em input esperado pelo contacts domain
  async createFromDraftRow(userId: string, row: { payload: Record<string, unknown> }) {
    return this.service.create.execute({
      userId,
      name: String(row.payload.name ?? "").trim(),
      email: row.payload.email ? String(row.payload.email) : null,
      phone: row.payload.phone ? String(row.payload.phone) : null,
      company: row.payload.company ? String(row.payload.company) : null,
      tags: Array.isArray(row.payload.tags) ? row.payload.tags.map(String) : [],
    });
  }
}
```

---

### 2.5 Ubiquitous Language

#### O que é Ubiquitous Language?

**Definição**: Uma linguagem compartilhada entre desenvolvedores e especialistas de negócio, usada consistentemente no código, documentação e conversas.

**Características**:

- **Código reflete o negócio**: classes, métodos e variáveis usam termos do domínio.
- **Sem tradução**: não há "tradução" entre termos técnicos e de negócio.
- **Evolui**: muda conforme o entendimento do domínio melhora.
- **Documentada**: mantida em um glossário vivo por domínio.

**Como Implementar**:

1. **Glossário de Domínio**: arquivo `<domain>.md` dentro de cada domínio ou consolidado em `ai/domains.md`.
2. **Código Expressivo**: classes e métodos usam linguagem do negócio.
3. **Testes como Documentação**: testes descrevem comportamento em linguagem de negócio.

**Template de Glossário**:

```md
# Glossário de Domínio: Contacts

## Conceitos Principais

### Contact
**Definição**: Registro de um relacionamento pessoal/profissional do usuário.

**Invariantes**:
- Name tem 2-120 caracteres.
- Email, se informado, é válido.
- Tags são normalizadas (trim + lower).

**Eventos de Domínio**:
- ContactCreated: quando um novo Contact é criado.
- ContactUpdated: quando name/email/phone/company/tags mudam.
- ContactDeleted: quando o Contact é removido.

## Processos de Negócio

### Criar Contact
1. Usuário preenche formulário.
2. Server Action valida input via Zod.
3. Use case valida regras de domínio e persiste.
4. Cache de /contacts é invalidado.

**Regras**:
- Usuário só vê/edita seus próprios contacts.
- Email não precisa ser único por usuário (pessoas podem compartilhar email).

## Tabela Ubíqua

| Termo de Negócio | Termo Técnico            | Definição                     |
| ---------------- | ------------------------ | ----------------------------- |
| Contact          | Contact (entity)         | Relacionamento do usuário     |
| Criar contato    | createContactAction      | Adiciona novo contato         |
| Tag              | TagVO / tags: string[]   | Marcador normalizado          |
```

**No Código**:

```ts
// CORRETO: usa linguagem ubíqua
export class Contact {
  update(input: UpdateContactInput): void {
    // ...
  }
}

// INCORRETO: usa termos técnicos genéricos
export class ContactModel {
  changeData(data: unknown): void {
    // Muito genérico, perde semântica
  }
}
```

---

## 3. Estrutura do Projeto (DDD Híbrido)

### 3.1 As Quatro Camadas

A arquitetura DDD Híbrida organiza o código em quatro camadas por domínio, cada uma com responsabilidades bem definidas.

#### Domain Layer (Camada de Domínio)

**Responsabilidade**: contém a lógica de negócio pura, sem dependências externas.

**O que vive aqui**:

- **Entities**: objetos com identidade persistente (`contact.entity.ts`).
- **Value Objects**: objetos imutáveis definidos por atributos (`email.vo.ts`, `tag.vo.ts`).
- **Aggregates**: clusters de entities com um root (`import-draft.aggregate.ts`).
- **Domain Errors**: classes de erro específicas (`contact-errors.ts`).
- **Domain Services**: lógica que não pertence a uma entity específica.
- **Types**: shapes puros e inputs de construção (`contact.types.ts`).

**O que NÃO vive aqui**:

- Repositories (são infrastructure).
- Use Cases (são application).
- Server Actions (são presentation).
- Prisma imports ou `@prisma/client` (são infrastructure).
- React, `next/*`, `auth()` (são presentation).

**Regra de Dependência**: Domain não depende de NADA. Nem `next`, nem `prisma`, nem `zod` (o `zod` entra por cima nas camadas superiores).

```
domain/
├── contact.entity.ts
├── contact.types.ts
├── contact-errors.ts
├── value-objects/
│   ├── email.vo.ts
│   └── tag.vo.ts
└── services/
    └── contact-merge.service.ts   (opcional)
```

#### Application Layer (Camada de Aplicação)

**Responsabilidade**: orquestra o fluxo da aplicação, coordena entities/aggregates e define interfaces (ports).

**O que vive aqui**:

- **Use Cases**: casos de uso específicos (`create-contact.use-case.ts`).
- **Ports**: interfaces que definem contratos (`contact.repository.ts`).
  - **Inbound Ports**: interfaces de entrada (o que a aplicação oferece — opcional).
  - **Outbound Ports**: interfaces de saída (o que a aplicação precisa de fora — obrigatório para repositories).
- **DTOs / Zod schemas**: quando o schema é compartilhado entre várias actions, mora aqui.
- **Application Services**: agregador que expõe todos os use cases de um domínio com injeção manual.

**O que NÃO vive aqui**:

- Implementações de repositories (são infrastructure).
- Server Actions (são presentation).
- Lógica de negócio complexa (é domain).

**Regra de Dependência**: Application depende apenas de Domain.

```
application/
├── ports/
│   └── contact.repository.ts           # outbound port
├── use-cases/
│   ├── create-contact.use-case.ts
│   ├── update-contact.use-case.ts
│   ├── delete-contact.use-case.ts
│   ├── list-contacts.use-case.ts
│   └── get-contact.use-case.ts
├── dto/                                # opcional: schemas Zod compartilhados
│   └── contact.schemas.ts
└── services/
    └── contact.service.ts              # agregador de use cases
```

#### Infrastructure Layer (Camada de Infraestrutura)

**Responsabilidade**: implementações técnicas e adaptadores para o mundo externo.

**O que vive aqui**:

- **Persistence**: repositórios Prisma (`prisma-contact.repository.ts`).
- **Mappers**: tradução entre row do Prisma e entity do domínio.
- **External APIs**: adaptadores para serviços externos (email, storage).
- **ACL**: adaptadores para outros bounded contexts.

**O que NÃO vive aqui**:

- Lógica de negócio (é domain).
- Orquestração de fluxo de aplicação (é application).
- Server Actions (é presentation).

**Regra de Dependência**: Infrastructure depende de Application (implementa suas ports) e de Domain (constrói entities via `fromPersistence`). Nunca o inverso.

```
infrastructure/
├── prisma-contact.repository.ts        # implementa IContactRepository
├── mappers/
│   └── contact.mapper.ts
└── external/                           # opcional
    └── sendgrid-email.adapter.ts
```

#### Presentation Layer (Camada de Apresentação)

**Responsabilidade**: adapta o mundo externo (HTTP/React) para o core da aplicação via Server Actions.

**O que vive aqui**:

- **Server Actions**: funções `"use server"` que autenticam, validam input com Zod, instanciam o service com repos concretos e retornam `ActionResult<T>`.
- **React Server Components** (se locais ao domínio): páginas que carregam dados via `fetch` direto do Prisma ou chamando use cases.
- **Client Components**: UI que consome os resultados das actions.

```
presentation/
├── actions/
│   └── contact.actions.ts              # "use server"
├── components/
│   ├── contact-list.tsx                # Client Component
│   ├── contact-form.tsx
│   └── contact-card.tsx
├── hooks/
│   └── use-contact-form.ts
└── pages/
    └── contacts-page.tsx               # RSC
```

---

### 3.2 Estrutura de Pastas Padrão

**Estrutura Completa de um Bounded Context (domínio)** — exemplo real `contacts/`:

```
src/domains/contacts/
│
├── domain/                                   # Camada de Domínio
│   ├── contact.entity.ts
│   ├── contact.types.ts
│   ├── contact-errors.ts
│   ├── value-objects/
│   │   └── email.vo.ts
│   └── services/
│       └── (opcional)
│
├── application/                              # Camada de Aplicação
│   ├── ports/
│   │   └── contact.repository.ts
│   ├── use-cases/
│   │   ├── create-contact.use-case.ts
│   │   ├── update-contact.use-case.ts
│   │   ├── delete-contact.use-case.ts
│   │   ├── list-contacts.use-case.ts
│   │   └── get-contact.use-case.ts
│   ├── dto/
│   │   └── contact.schemas.ts (opcional)
│   └── services/
│       └── contact.service.ts
│
├── infrastructure/                           # Camada de Infraestrutura
│   ├── prisma-contact.repository.ts
│   └── mappers/
│       └── contact.mapper.ts
│
├── presentation/                             # Camada de Apresentação
│   ├── actions/
│   │   └── contact.actions.ts
│   ├── components/
│   │   ├── contact-list.tsx
│   │   └── contact-form.tsx
│   └── pages/
│       └── contacts-page.tsx
│
├── index.ts                                  # barrel export da API pública
└── contacts-domain.md                        # glossário de domínio (opcional)
```

**Notas Importantes**:

1. **Barrel exports**: cada domínio tem um `index.ts` reexportando sua API pública (tipicamente as Server Actions e o `Service`).
2. **Testes**: ficam em `tests/` na raiz do repo, espelhando a estrutura do domínio.
3. **Glossário de Domínio**: `contacts-domain.md` documenta a linguagem ubíqua; pode ser omitido para domínios pequenos.
4. **Prisma Schema**: centralizado em `prisma/schema.prisma`. Migrations em `prisma/migrations/`.

---

### 3.3 Regras de Dependência entre Camadas

**Princípio Fundamental**: dependências sempre apontam para dentro (em direção ao Domain).

```
┌──────────────────────────────────────────┐
│   Presentation Layer                     │
│   (Server Actions, RSC, Client UI)       │
│          ↓ depends on                    │
│  ┌────────────────────────────────────┐  │
│  │  Infrastructure Layer              │  │
│  │  (Prisma repos, Mappers, Adapters) │  │
│  │          ↓ depends on              │  │
│  │  ┌──────────────────────────────┐  │  │
│  │  │  Application Layer           │  │  │
│  │  │  (Use Cases, Ports, DTOs)    │  │  │
│  │  │        ↓ depends on          │  │  │
│  │  │  ┌────────────────────────┐  │  │  │
│  │  │  │  Domain Layer          │  │  │  │
│  │  │  │  (Pure Business Logic) │  │  │  │
│  │  │  │  NO DEPENDENCIES       │  │  │  │
│  │  │  └────────────────────────┘  │  │  │
│  │  └──────────────────────────────┘  │  │
│  └────────────────────────────────────┘  │
└──────────────────────────────────────────┘
```

**Regras Específicas**:

1. **Domain Layer**:

   ```ts
   // PERMITIDO: Domain só usa TS puro (e tipos do próprio domain)
   import type { ContactProps } from "./contact.types";

   // PROIBIDO: Domain importando de fora
   import { prisma } from "@/lib/prisma";               // PROIBIDO
   import { auth } from "@/lib/auth/auth";              // PROIBIDO
   import { revalidatePath } from "next/cache";         // PROIBIDO
   import { z } from "zod";                             // PROIBIDO (use validação manual ou mova para application)
   ```

2. **Application Layer**:

   ```ts
   // PERMITIDO: Application depende de Domain e define interfaces
   import { Contact } from "@/domains/contacts/domain/contact.entity";
   import type { IContactRepository } from "../ports/contact.repository";
   import { z } from "zod";

   export class CreateContactUseCase {
     constructor(private readonly repo: IContactRepository) {}
     // ...
   }

   // PROIBIDO: Application importando implementações concretas
   import { PrismaContactRepository } from "../../infrastructure/prisma-contact.repository";  // PROIBIDO
   import { prisma } from "@/lib/prisma";                                                     // PROIBIDO
   ```

3. **Infrastructure Layer**:

   ```ts
   // PERMITIDO: Infrastructure implementa as ports definidas em Application
   import { prisma } from "@/lib/prisma";
   import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";
   import { Contact } from "@/domains/contacts/domain/contact.entity";

   export class PrismaContactRepository implements IContactRepository {
     async findById(id: string): Promise<Contact | null> {
       const row = await prisma.contact.findUnique({ where: { id } });
       return row ? ContactMapper.toDomain(row) : null;
     }
   }
   ```

4. **Presentation Layer**:

   ```ts
   // PERMITIDO: Presentation instancia o service com a infra concreta
   "use server";
   import { auth } from "@/lib/auth/auth";
   import { ContactService } from "@/domains/contacts/application/services/contact.service";
   import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";

   export async function createContactAction(input: unknown) {
     // ...
     const service = new ContactService(new PrismaContactRepository());
     // ...
   }
   ```

**Inversão de Dependência (DIP)**:

Application define **interfaces (ports)**, Infrastructure **implementa**:

```ts
// application/ports/contact.repository.ts
export interface IContactRepository {
  findById(id: string): Promise<Contact | null>;
  findManyByUserId(userId: string, filters?: ListContactsFilters): Promise<Contact[]>;
  create(contact: Contact): Promise<Contact>;
  update(contact: Contact): Promise<Contact>;
  delete(id: string): Promise<void>;
}

// infrastructure/prisma-contact.repository.ts
export class PrismaContactRepository implements IContactRepository {
  // implementação com Prisma
}

// presentation/actions/contact.actions.ts
const service = new ContactService(new PrismaContactRepository());
```

Como não há container de DI, a "ligação" entre port e adapter é feita **manualmente** no construtor do `ContactService` dentro da Server Action. Isso é intencional — mantém o código explícito, fácil de seguir e ideal para workshop.

---

## 4. Ports e Adapters (Hexagonal Architecture)

### 4.1 Conceito de Ports e Adapters

**Ports** são interfaces (contratos) que definem como a aplicação interage com o mundo externo.
**Adapters** são implementações concretas dessas interfaces.

```
                 ┌──────────────────────────────────┐
                 │     Application Core             │
                 │                                  │
   ┌──────────┐  │  ┌────────────────────────┐     │
   │ Inbound  │  │  │   Domain Logic         │     │
   │ Adapter  │──▶│   (Use Cases)          │──┐  │
   │ (Server  │  │  └────────────────────────┘  │  │
   │  Action) │  │                                │  │
   └──────────┘  │                                ▼  │
                 │                       ┌────────────────┐
                 │                       │ Outbound Port  │
                 │                       │ (Interface)    │
                 │                       └────────────────┘
                 └──────────────────────────────┼──────────┘
                                                │
                                                ▼
                                       ┌─────────────────┐
                                       │ Outbound Adapter│
                                       │ (Prisma Repo)   │
                                       └─────────────────┘
```

### 4.2 Inbound Ports (Use Case Interfaces)

**Definição**: interfaces que definem o que a aplicação oferece para o mundo externo.

**Quando criar**:

- Para use cases complexos que podem ter múltiplas implementações.
- Quando precisa testar com mocks.
- Para documentar contratos públicos da aplicação.

**Opcional**: para use cases simples, pode usar a classe concreta diretamente (padrão atual no `contacts/`).

**Template**:

```ts
// application/ports/inbound/create-contact.port.ts (opcional)
export interface ICreateContact {
  execute(input: CreateContactUseCaseInput): Promise<Contact>;
}

// application/use-cases/create-contact.use-case.ts
export class CreateContactUseCase implements ICreateContact {
  constructor(private readonly repo: IContactRepository) {}
  async execute(input: CreateContactUseCaseInput): Promise<Contact> {
    // ...
  }
}
```

### 4.3 Outbound Ports (Repository Interfaces)

**Definição**: interfaces que definem o que a aplicação precisa do mundo externo (banco, APIs, etc.).

**Quando criar**: **SEMPRE**. Repositories devem sempre ter uma interface (port).

**Template**:

```ts
// application/ports/contact.repository.ts
import type { Contact } from "@/domains/contacts/domain/contact.entity";
import type { ListContactsFilters } from "@/domains/contacts/domain/contact.types";

export interface IContactRepository {
  findById(id: string): Promise<Contact | null>;
  findManyByUserId(userId: string, filters?: ListContactsFilters): Promise<Contact[]>;
  create(contact: Contact): Promise<Contact>;
  update(contact: Contact): Promise<Contact>;
  delete(id: string): Promise<void>;
}
```

```ts
// infrastructure/prisma-contact.repository.ts
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { Contact } from "@/domains/contacts/domain/contact.entity";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";
import { ContactMapper } from "./mappers/contact.mapper";

export class PrismaContactRepository implements IContactRepository {
  async findById(id: string): Promise<Contact | null> {
    const row = await prisma.contact.findUnique({ where: { id } });
    return row ? ContactMapper.toDomain(row) : null;
  }

  async findManyByUserId(userId: string, filters?: ListContactsFilters): Promise<Contact[]> {
    const where: Prisma.ContactWhereInput = { userId };
    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { company: { contains: q, mode: "insensitive" } },
      ];
    }
    if (filters?.tag?.trim()) {
      where.tags = { has: filters.tag.trim().toLowerCase() };
    }
    const rows = await prisma.contact.findMany({ where, orderBy: { createdAt: "desc" } });
    return rows.map(ContactMapper.toDomain);
  }

  async create(contact: Contact): Promise<Contact> {
    const data = ContactMapper.toPersistence(contact);
    const row = await prisma.contact.create({ data });
    return ContactMapper.toDomain(row);
  }

  async update(contact: Contact): Promise<Contact> {
    const data = ContactMapper.toPersistence(contact);
    const row = await prisma.contact.update({
      where: { id: data.id },
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        company: data.company,
        tags: data.tags,
        updatedAt: data.updatedAt,
      },
    });
    return ContactMapper.toDomain(row);
  }

  async delete(id: string): Promise<void> {
    await prisma.contact.delete({ where: { id } });
  }
}
```

### 4.4 Adapters (Implementações)

#### Inbound Adapters (Server Actions)

**Responsabilidade**: receber requisições externas (form submit, RPC do client) e delegar para Application Layer.

**Template**:

```ts
// presentation/actions/contact.actions.ts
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
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

const createInputSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
  company: z.string().max(120).optional().nullable(),
  tags: z.array(z.string()).optional(),
});

export async function createContactAction(
  input: z.infer<typeof createInputSchema>,
): Promise<ActionResult<ContactProps>> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, error: { code: "UNAUTHENTICATED", message: "Sessão expirada." } };
  }

  try {
    const parsed = createInputSchema.parse(input);
    const service = new ContactService(new PrismaContactRepository());
    const contact = await service.create.execute({ userId: session.user.id, ...parsed });
    revalidatePath("/contacts");
    return { ok: true, data: contact.toJSON() };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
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
```

#### Outbound Adapters (Repositories)

Já coberto acima em "Outbound Ports".

#### Outbound Adapters (External Services)

**Template**:

```ts
// application/ports/email.sender.ts
export interface IEmailSender {
  send(input: { to: string; subject: string; body: string }): Promise<void>;
}

// infrastructure/external/sendgrid-email.adapter.ts
import type { IEmailSender } from "@/domains/contacts/application/ports/email.sender";

export class SendgridEmailAdapter implements IEmailSender {
  async send(input: { to: string; subject: string; body: string }): Promise<void> {
    try {
      const response = await fetch("https://api.sendgrid.com/v3/mail/send", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ /* ... */ }),
      });
      if (!response.ok) throw new Error(`Sendgrid error: ${response.status}`);
    } catch (error) {
      throw new EmailSenderError("Failed to send email", { cause: error });
    }
  }
}
```

---

## 5. Naming Conventions

### 5.1 Server Actions (camelCase)

- **Actions**: `createContactAction`, `updateContactAction`, `deleteContactAction`, `listContactsAction`, `searchContactsAction`.
- **Sufixo obrigatório**: `...Action` no nome, para deixar claro que é um entrypoint de borda.
- **Schemas Zod**: `createInputSchema`, `updateInputSchema`, `deleteInputSchema` — locais ao arquivo da action, a menos que sejam compartilhados.
- **Tipos derivados**: use `z.infer<typeof schema>` diretamente, sem criar alias desnecessários.

### 5.2 Banco de Dados

- **Tabelas (Prisma models)**: PascalCase (`Contact`, `User`, `ImportDraft`).
- **Colunas**: camelCase (`userId`, `createdAt`, `updatedAt`, `passwordHash`).
- **Foreign Keys**: `<entity>Id` (`userId`, `importDraftId`).
- **Índices compostos**: `@@index([userId, createdAt])` — sempre incluir a coluna de owner primeiro para permitir scoping eficiente.

### 5.3 Código TypeScript

- **Classes**: PascalCase.
  - Entities: `Contact`, `User`, `ImportDraft` (sem sufixo `Entity` — a importação `Contact` já é inequívoca dentro do domínio).
  - Value Objects: `EmailVO`, `TagVO`, `MoneyVO`.
  - Aggregates: `ImportDraft` (mesmo padrão de entity; a diferença está no comportamento, não no nome).
  - Services: `ContactService`.
  - Use Cases: `CreateContactUseCase`, `UpdateContactUseCase`.
  - Repositories: `PrismaContactRepository` (com prefixo do mecanismo).
  - Errors: `ContactValidationError`, `ContactNotFoundError`.

- **Métodos**: camelCase (`create`, `findById`, `updateName`).
- **Variáveis**: camelCase (`contactId`, `userId`, `session`).

- **Arquivos**:
  - Entities: `contact.entity.ts`, `import-draft.aggregate.ts`.
  - Value Objects: `email.vo.ts`, `tag.vo.ts`.
  - Use Cases: `create-contact.use-case.ts`, `update-contact.use-case.ts`.
  - Repos: `prisma-contact.repository.ts`.
  - Ports: `contact.repository.ts` (interface, sufixo `.repository.ts`).
  - Services: `contact.service.ts`.
  - Actions: `contact.actions.ts`.
  - Mappers: `contact.mapper.ts`.
  - Errors: `contact-errors.ts`.

### 5.4 Error Codes

- **Sempre SCREAMING_SNAKE_CASE** (`CONTACT_NOT_FOUND`, `CONTACT_VALIDATION_ERROR`, `UNAUTHENTICATED`).
- **Prefixo do domínio**: para erros de negócio (`CONTACT_*`, `IMPORT_DRAFT_*`). Erros genéricos não precisam de prefixo (`UNAUTHENTICATED`, `VALIDATION_ERROR`, `INTERNAL_ERROR`).
- **Static readonly no classe**: toda classe de erro expõe `static readonly code = "..."` + `readonly code = ClassName.code`.

### 5.5 Consulta Obrigatória para IA

Antes de criar um novo domínio, a IA **DEVE** perguntar:

> "Qual é o nome do Bounded Context (domínio) para esta funcionalidade?"
>
> Exemplos: `contacts`, `import-drafts`, `billing`, `reports`.

E para cada entity:

> "Qual é o nome da Entity principal deste domínio?"
>
> Exemplos: `Contact`, `ImportDraft`, `Invoice`, `Report`.

---

## 6. Camadas da Arquitetura

### 6.1 Domain Layer (Core Business Logic)

#### 6.1.1 Entities

Já coberto na seção "2.1 Entities vs Value Objects".

**Pontos-chave**:

- Construtor **privado**; use factory methods (`create`, `fromPersistence`).
- Props encapsuladas em um `props: EntityProps` privado.
- Getters em camelCase; mutações através de métodos de negócio (`update`, `rename`, etc.).
- `toJSON()` retorna shape plano para cruzar a fronteira serializada.
- **Validação de invariantes** dentro dos factory methods e dos métodos de negócio — nunca confie no caller.

#### 6.1.2 Value Objects

Já coberto na seção "2.1 Entities vs Value Objects".

**Pontos-chave**:

- Imutáveis.
- Construtor privado; `static create` valida e retorna.
- `equals(other)` obrigatório.
- Sem getters que exponham estado mutável; retorne primitives ou novos VOs.

#### 6.1.3 Aggregates

Já coberto na seção "2.2 Aggregates e Aggregate Roots".

**Pontos-chave**:

- Root é o único ponto de entrada para modificações no cluster.
- Filhas não saem do aggregate isoladas (não retorne referências mutáveis — use `Object.freeze([...])` ou clone).
- Uma transação Prisma = um aggregate.

#### 6.1.4 Domain Errors

**Template**:

```ts
// domain/contact-errors.ts
export class ContactValidationError extends Error {
  static readonly code = "CONTACT_VALIDATION_ERROR";
  readonly code = ContactValidationError.code;
  readonly field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.name = "ContactValidationError";
    this.field = field;
  }
}

export class ContactNotFoundError extends Error {
  static readonly code = "CONTACT_NOT_FOUND";
  readonly code = ContactNotFoundError.code;

  constructor(id: string) {
    super(`Contato ${id} não encontrado.`);
    this.name = "ContactNotFoundError";
  }
}

export class ContactForbiddenError extends Error {
  static readonly code = "CONTACT_FORBIDDEN";
  readonly code = ContactForbiddenError.code;

  constructor() {
    super("Você não tem permissão para este contato.");
    this.name = "ContactForbiddenError";
  }
}
```

**Regras**:

- Toda classe estende `Error`.
- `static readonly code` + `readonly code` (permite `MyError.code` estaticamente E `err.code` em runtime).
- Mensagens em pt-BR voltadas ao usuário final (o toast/inline error mostra direto).
- `field?` para erros que apontam para um campo específico de formulário.

#### 6.1.5 Domain Services

**Definição**: lógica de negócio que não pertence naturalmente a uma Entity ou Value Object específico, mas que é puramente de domínio.

**Quando criar**:

- Operação envolve múltiplas entities.
- Lógica de negócio não tem "dono" natural.
- Algoritmo complexo que precisa ser testado isoladamente.

**Template**:

```ts
// domain/services/contact-merge.service.ts
import { Contact } from "../contact.entity";

export class ContactMergeService {
  // Merge de dois contatos mantendo o mais antigo como canonical,
  // unificando tags e preferindo valores não-nulos do mais novo.
  merge(canonical: Contact, duplicate: Contact): Contact {
    const canonicalJson = canonical.toJSON();
    const duplicateJson = duplicate.toJSON();

    const mergedTags = Array.from(new Set([...canonicalJson.tags, ...duplicateJson.tags]));

    return Contact.fromPersistence({
      ...canonicalJson,
      email: canonicalJson.email ?? duplicateJson.email,
      phone: canonicalJson.phone ?? duplicateJson.phone,
      company: canonicalJson.company ?? duplicateJson.company,
      tags: mergedTags,
      updatedAt: new Date(),
    });
  }
}
```

---

### 6.2 Application Layer (Orchestration)

#### 6.2.1 Use Cases

**Responsabilidade**: implementar um caso de uso específico da aplicação.

**Características**:

- Um use case = uma ação específica do usuário.
- Orquestra entities/aggregates do Domain.
- Usa repositories através de ports (interfaces).
- Emite side effects explícitos (via adapters) quando necessário.
- NÃO contém regras de negócio (isso é do Domain).

**Template Completo**:

```ts
// application/use-cases/create-contact.use-case.ts
import { randomUUID } from "crypto";
import { z } from "zod";

import { Contact } from "@/domains/contacts/domain/contact.entity";
import { ContactValidationError } from "@/domains/contacts/domain/contact-errors";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";

export const createContactSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
  company: z.string().max(120).optional().nullable(),
  tags: z.array(z.string().min(1).max(32)).max(20).optional(),
});

export type CreateContactUseCaseInput = z.infer<typeof createContactSchema> & {
  userId: string;
};

export class CreateContactUseCase {
  constructor(private readonly repo: IContactRepository) {}

  async execute(input: CreateContactUseCaseInput): Promise<Contact> {
    // 1. Defesa em profundidade: valida novamente com Zod
    const parsed = createContactSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new ContactValidationError(
        issue?.message ?? "Entrada inválida.",
        issue?.path[0] ? String(issue.path[0]) : undefined,
      );
    }

    // 2. Construir entity (que valida invariantes de domínio)
    const contact = Contact.create({
      id: randomUUID(),
      userId: input.userId,
      name: parsed.data.name,
      email: parsed.data.email ?? null,
      phone: parsed.data.phone ?? null,
      company: parsed.data.company ?? null,
      tags: parsed.data.tags ?? [],
    });

    // 3. Persistir
    return this.repo.create(contact);
  }
}
```

**Exemplo com carregamento de entity existente (update)**:

```ts
// application/use-cases/update-contact.use-case.ts
import { z } from "zod";
import type { Contact } from "@/domains/contacts/domain/contact.entity";
import {
  ContactForbiddenError,
  ContactNotFoundError,
} from "@/domains/contacts/domain/contact-errors";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";

export const updateContactSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
  company: z.string().max(120).optional().nullable(),
  tags: z.array(z.string()).optional(),
});

export type UpdateContactUseCaseInput = z.infer<typeof updateContactSchema> & {
  userId: string;
};

export class UpdateContactUseCase {
  constructor(private readonly repo: IContactRepository) {}

  async execute(input: UpdateContactUseCaseInput): Promise<Contact> {
    const existing = await this.repo.findById(input.id);
    if (!existing) throw new ContactNotFoundError(input.id);
    if (existing.userId !== input.userId) throw new ContactForbiddenError();

    existing.update({
      name: input.name,
      email: input.email,
      phone: input.phone,
      company: input.company,
      tags: input.tags,
    });

    return this.repo.update(existing);
  }
}
```

#### 6.2.2 Application Services

**Responsabilidade**: agregar múltiplos use cases em um ponto único de injeção manual.

**Template**:

```ts
// application/services/contact.service.ts
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";
import { CreateContactUseCase } from "@/domains/contacts/application/use-cases/create-contact.use-case";
import { UpdateContactUseCase } from "@/domains/contacts/application/use-cases/update-contact.use-case";
import { DeleteContactUseCase } from "@/domains/contacts/application/use-cases/delete-contact.use-case";
import { ListContactsUseCase } from "@/domains/contacts/application/use-cases/list-contacts.use-case";
import { GetContactUseCase } from "@/domains/contacts/application/use-cases/get-contact.use-case";

/**
 * Aggregates the contact use cases into a single object.
 * Use cases receive the repo via manual DI — keeps the service thin
 * and easy to reason about in a workshop setting.
 */
export class ContactService {
  readonly create: CreateContactUseCase;
  readonly update: UpdateContactUseCase;
  readonly delete: DeleteContactUseCase;
  readonly list: ListContactsUseCase;
  readonly get: GetContactUseCase;

  constructor(repo: IContactRepository) {
    this.create = new CreateContactUseCase(repo);
    this.update = new UpdateContactUseCase(repo);
    this.delete = new DeleteContactUseCase(repo);
    this.list = new ListContactsUseCase(repo);
    this.get = new GetContactUseCase(repo);
  }
}
```

**Princípios do Service**:

- **Fino**: apenas agrega use cases; não contém lógica.
- **DI manual**: recebe a port no construtor, instancia cada use case com ela.
- **Não exporta funções soltas**: sempre use a classe — mantém consistência.

#### 6.2.3 DTOs e Zod Schemas

**Input schemas (por use case)**:

```ts
// application/use-cases/create-contact.use-case.ts (trecho)
export const createContactSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(40).optional().nullable(),
  company: z.string().max(120).optional().nullable(),
  tags: z.array(z.string().min(1).max(32)).max(20).optional(),
});

export type CreateContactUseCaseInput = z.infer<typeof createContactSchema> & {
  userId: string;
};
```

**Schema na borda da Server Action (duplicação intencional)**:

```ts
// presentation/actions/contact.actions.ts (trecho)
const createInputSchema = z.object({
  name: z.string({ required_error: "Nome é obrigatório." })
    .min(2, "Nome deve ter pelo menos 2 caracteres.")
    .max(120, "Nome excede 120 caracteres."),
  email: z.string().email("Email inválido.").optional().nullable()
    .or(z.literal("").transform(() => null)),
  // ...
});
```

> **Por que duplicar?** O schema na Server Action foca em **mensagens voltadas ao usuário** (pt-BR, específicas do formulário). O schema no use case foca em **limites de domínio** (regras que precisam existir mesmo quando a action não é chamada). É defesa em profundidade.

**Output DTOs (tipos derivados)**:

- **Prefira** reutilizar `ContactProps` do domain como shape de saída.
- Se precisar de um shape diferente no client (ex.: com campos calculados), crie um `ContactSummaryDTO` em `application/dto/contact.dto.ts`.

```ts
// application/dto/contact.dto.ts (opcional)
import type { ContactProps } from "@/domains/contacts/domain/contact.types";

export type ContactSummaryDTO = Pick<ContactProps, "id" | "name" | "email" | "company"> & {
  tagCount: number;
};

export const toContactSummary = (c: ContactProps): ContactSummaryDTO => ({
  id: c.id,
  name: c.name,
  email: c.email,
  company: c.company,
  tagCount: c.tags.length,
});
```

---

### 6.3 Infrastructure Layer (Technical Implementations)

#### 6.3.1 Repositories (Prisma)

**Template Completo**:

```ts
// infrastructure/prisma-contact.repository.ts
import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import { Contact } from "@/domains/contacts/domain/contact.entity";
import type { ListContactsFilters } from "@/domains/contacts/domain/contact.types";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";

import { ContactMapper } from "./mappers/contact.mapper";

export class PrismaContactRepository implements IContactRepository {
  async findById(id: string): Promise<Contact | null> {
    const row = await prisma.contact.findUnique({ where: { id } });
    return row ? ContactMapper.toDomain(row) : null;
  }

  async findManyByUserId(
    userId: string,
    filters?: ListContactsFilters,
  ): Promise<Contact[]> {
    const where: Prisma.ContactWhereInput = { userId };

    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { email: { contains: q, mode: "insensitive" } },
        { company: { contains: q, mode: "insensitive" } },
      ];
    }
    if (filters?.tag?.trim()) {
      where.tags = { has: filters.tag.trim().toLowerCase() };
    }

    const rows = await prisma.contact.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    return rows.map(ContactMapper.toDomain);
  }

  async create(contact: Contact): Promise<Contact> {
    const data = ContactMapper.toPersistence(contact);
    const row = await prisma.contact.create({ data });
    return ContactMapper.toDomain(row);
  }

  async update(contact: Contact): Promise<Contact> {
    const data = ContactMapper.toPersistence(contact);
    const row = await prisma.contact.update({
      where: { id: data.id },
      data: {
        name: data.name,
        email: data.email,
        phone: data.phone,
        company: data.company,
        tags: data.tags,
        updatedAt: data.updatedAt,
      },
    });
    return ContactMapper.toDomain(row);
  }

  async delete(id: string): Promise<void> {
    await prisma.contact.delete({ where: { id } });
  }
}
```

**Regras de Repository**:

1. **NUNCA exponha o row do Prisma para fora**: sempre converta para `Contact` via `ContactMapper.toDomain`.
2. **NUNCA importe entities de outros domínios**: se precisar, use ACL (ver 2.4).
3. **Escopo por owner em TODA query**: `where: { userId, ... }` é o padrão. Se a query precisa ser global (ex.: admin), deixe claríssimo no nome do método e documente.
4. **Transações**: use `prisma.$transaction([...])` para múltiplas writes atômicas. Se precisa acesso a um client transacional, aceite-o como parâmetro opcional:

   ```ts
   async create(contact: Contact, tx?: Prisma.TransactionClient): Promise<Contact> {
     const client = tx ?? prisma;
     const row = await client.contact.create({ data: ContactMapper.toPersistence(contact) });
     return ContactMapper.toDomain(row);
   }
   ```

5. **Erros do Prisma**: re-lance como erros do domínio quando fizer sentido:

   ```ts
   import { Prisma } from "@prisma/client";

   try {
     // ...
   } catch (err) {
     if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
       throw new ContactNotFoundError(id);
     }
     throw err;
   }
   ```

#### 6.3.2 Mappers

**Template**:

```ts
// infrastructure/mappers/contact.mapper.ts
import type { Contact as PrismaContact } from "@prisma/client";

import { Contact } from "@/domains/contacts/domain/contact.entity";

export const ContactMapper = {
  toDomain(row: PrismaContact): Contact {
    return Contact.fromPersistence({
      id: row.id,
      userId: row.userId,
      name: row.name,
      email: row.email,
      phone: row.phone,
      company: row.company,
      tags: [...row.tags],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  },

  toPersistence(entity: Contact): {
    id: string;
    userId: string;
    name: string;
    email: string | null;
    phone: string | null;
    company: string | null;
    tags: string[];
    createdAt: Date;
    updatedAt: Date;
  } {
    const json = entity.toJSON();
    return {
      id: json.id,
      userId: json.userId,
      name: json.name,
      email: json.email,
      phone: json.phone,
      company: json.company,
      tags: json.tags,
      createdAt: json.createdAt,
      updatedAt: json.updatedAt,
    };
  },
};
```

**Regras de Mapper**:

- **Dois métodos**: `toDomain(row)` e `toPersistence(entity)`.
- **Tipagem explícita**: `PrismaContact` do client do Prisma como input do `toDomain`.
- **Cópia de arrays**: use `[...row.tags]` para evitar mutação acidental do row.
- **Zero lógica**: mapper é só tradução de shape — qualquer transformação (normalização, default) deve ocorrer na entity (`Contact.create`) ou no use case.

---

### 6.4 Presentation Layer (Server Actions)

#### 6.4.1 Anatomia de uma Server Action

Toda Server Action segue **exatamente** esta ordem de operações:

1. `"use server";` no topo do arquivo.
2. `const session = await auth();` na primeira linha útil.
3. Guard: se não autenticado, retorna `{ ok: false, error: { code: "UNAUTHENTICATED", ... } }`.
4. Valida input com Zod (`schema.parse` dentro de try/catch).
5. Instancia o service com o repo concreto do Prisma.
6. Chama o use case.
7. `revalidatePath` (ou `revalidateTag`) se houve mutação.
8. Retorna `{ ok: true, data: entity.toJSON() }` ou `{ ok: false, error: toActionError(err) }`.

**Template completo** (já mostrado acima, reproduzido aqui como referência estrutural):

```ts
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
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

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
  name: z.string().min(2).max(120),
  email: z.string().email().optional().nullable(),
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
    const contact = await service.create.execute({ userId: authed.userId, ...parsed });
    revalidatePath("/contacts");
    return { ok: true, data: contact.toJSON() };
  } catch (err) {
    return { ok: false, error: toActionError(err) };
  }
}
```

#### 6.4.2 Regras da Presentation Layer

1. **Uma action por ação**: `createContactAction`, `updateContactAction`, `deleteContactAction` — cada uma em sua função exportada.
2. **NUNCA exponha a instância do service**: construa localmente com `buildService()`.
3. **NUNCA retorne a entity**: sempre `entity.toJSON()`.
4. **ActionResult<T> é obrigatório**: toda action retorna o union `{ ok: true; data } | { ok: false; error }`. Nada de throws atravessando o wire.
5. **revalidatePath depois de mutação**: `/contacts`, `/contacts/[id]` etc.
6. **Mensagens em pt-BR**: mensagens de erro são user-facing.
7. **Logs de erro inesperado**: `console.error("[<action>]", err)` antes de retornar `INTERNAL_ERROR`.

---

## 7. Server Actions e Error Handling Tipado

### 7.1 O Padrão `ActionResult<T>`

**Filosofia**: toda Server Action retorna um **discriminated union** tipado entre sucesso e erro, de forma que o client faz pattern matching seguro.

**Por quê?**

- Type-safe error handling no client sem `try/catch`.
- Erros fazem parte do **contrato** da action, não do canal HTTP.
- Client pode exibir mensagens inline (por `field`) sem inspecionar strings.
- Elimina a diferença entre "erro esperado" e "erro de rede".

**Template Canônico**:

```ts
// presentation/actions/contact.actions.ts (trecho)
export type ActionError = {
  code: string;    // SCREAMING_SNAKE_CASE, estável, consumível pelo client
  message: string; // pt-BR user-facing
  field?: string;  // nome do campo do form, para inline errors
};

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ActionError };
```

### 7.2 Consumo no Client

```tsx
"use client";
import { createContactAction } from "@/domains/contacts/presentation/actions/contact.actions";
import { useState, useTransition } from "react";

export function ContactForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  async function onSubmit(formData: FormData) {
    startTransition(async () => {
      const result = await createContactAction({
        name: String(formData.get("name") ?? ""),
        email: String(formData.get("email") ?? ""),
      });

      if (result.ok) {
        setFormError(null);
        setFieldErrors({});
        // success: toast + reset
        return;
      }

      // Pattern match no code
      switch (result.error.code) {
        case "UNAUTHENTICATED":
          window.location.href = "/login";
          break;
        case "CONTACT_VALIDATION_ERROR":
        case "VALIDATION_ERROR":
          if (result.error.field) {
            setFieldErrors({ [result.error.field]: result.error.message });
          } else {
            setFormError(result.error.message);
          }
          break;
        default:
          setFormError(result.error.message);
      }
    });
  }

  return <form action={onSubmit}>{/* ... */}</form>;
}
```

### 7.3 Regras de Error Handling

1. **Validation Errors** (Zod):
   - Capturados dentro do `try/catch` da action.
   - Normalizados via `toActionError` em `{ code: "VALIDATION_ERROR", message, field }`.

2. **Domain Errors** (regras de negócio):
   - Lançados como `ContactValidationError`, `ContactNotFoundError`, `ContactForbiddenError` etc. no use case.
   - Capturados na action, normalizados usando `err.code` como source of truth.

3. **Unexpected Errors** (bugs, infra):
   - Logados com `console.error("[<action>]", err)`.
   - Retornados como `{ code: "INTERNAL_ERROR", message: "Erro interno. Tente novamente." }`.
   - **Nunca** exponha a stack trace para o cliente.

4. **UNAUTHENTICATED**:
   - Retornado **antes** de qualquer lógica quando `auth()` falha.
   - Code fixo; o client redireciona para `/login`.

---

## 8. Sistema de Erros Customizados

### 8.1 Hierarquia de Erros

Ao contrário de muitos frameworks que exigem uma classe base abstrata, este repo mantém a hierarquia **plana**: cada erro estende `Error` diretamente e expõe `code`. Isso é intencional para simplicidade.

```ts
// domain/contact-errors.ts
export class ContactValidationError extends Error {
  static readonly code = "CONTACT_VALIDATION_ERROR";
  readonly code = ContactValidationError.code;
  readonly field?: string;

  constructor(message: string, field?: string) {
    super(message);
    this.name = "ContactValidationError";
    this.field = field;
  }
}

export class ContactNotFoundError extends Error {
  static readonly code = "CONTACT_NOT_FOUND";
  readonly code = ContactNotFoundError.code;

  constructor(id: string) {
    super(`Contato ${id} não encontrado.`);
    this.name = "ContactNotFoundError";
  }
}

export class ContactForbiddenError extends Error {
  static readonly code = "CONTACT_FORBIDDEN";
  readonly code = ContactForbiddenError.code;

  constructor() {
    super("Você não tem permissão para este contato.");
    this.name = "ContactForbiddenError";
  }
}
```

### 8.2 Onde Cada Erro Vive

| Erro                      | Camada         | Quem lança               |
| ------------------------- | -------------- | ------------------------ |
| `ContactValidationError`  | Domain         | `Contact.create`, VOs, `Contact.update` |
| `ContactNotFoundError`    | Domain         | Use case (após `repo.findById === null`) |
| `ContactForbiddenError`   | Domain         | Use case (após ownership check) |
| `VALIDATION_ERROR` (Zod)  | Presentation   | Zod (`schema.parse`)     |
| `UNAUTHENTICATED`         | Presentation   | Guard da action          |
| `INTERNAL_ERROR`          | Presentation   | Catch-all da action      |

### 8.3 Normalização na Borda

O normalizador `toActionError` é o **único ponto** onde erros do domínio são convertidos em `ActionError` plano. Se você criar um novo erro no domain, precisa atualizar também o `toActionError` da action — caso contrário, cairá no `INTERNAL_ERROR` genérico.

```ts
function toActionError(err: unknown): ActionError {
  if (err instanceof ContactValidationError) {
    return { code: err.code, message: err.message, field: err.field };
  }
  if (err instanceof ContactNotFoundError) {
    return { code: err.code, message: err.message };
  }
  if (err instanceof ContactForbiddenError) {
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

---

## 9. Autenticação e Autorização

### 9.1 Auth.js v5 (Credentials Provider)

**Estratégia**: Auth.js v5 com Credentials provider. Sessão via cookie httpOnly emitido pelo próprio Auth.js. O helper `auth()` é exportado de `src/lib/auth/auth.ts`.

```ts
// src/lib/auth/auth.ts (referência — não modificar neste doc)
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";

export const { auth, handlers, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email ?? "");
        const password = String(credentials?.password ?? "");
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return null;
        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;
        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.sub = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
```

### 9.2 Uso nas Server Actions

**Template canônico**:

```ts
"use server";
import { auth } from "@/lib/auth/auth";

export async function someAction(input: Input): Promise<ActionResult<Output>> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, error: { code: "UNAUTHENTICATED", message: "Sessão expirada." } };
  }
  const userId = session.user.id;
  // ... resto
}
```

### 9.3 Uso em React Server Components

```tsx
// app/contacts/page.tsx
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/auth";
import { ContactService } from "@/domains/contacts/application/services/contact.service";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";

export default async function ContactsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const service = new ContactService(new PrismaContactRepository());
  const contacts = await service.list.execute({ userId: session.user.id });

  return <ContactList contacts={contacts.map((c) => c.toJSON())} />;
}
```

### 9.4 Autorização (ownership)

Este repo não tem RBAC formal — o modelo de autorização é **ownership por userId**. Todo recurso pertence a um usuário, e o use case deve validar que `entity.userId === session.user.id`.

```ts
// use-case
const existing = await this.repo.findById(input.id);
if (!existing) throw new ContactNotFoundError(input.id);
if (existing.userId !== input.userId) throw new ContactForbiddenError();
```

**Se adicionar RBAC no futuro**: estenda a session com `role` no callback do Auth.js, e adicione um guard `requireRole("admin")` na Server Action. Não misture papéis na camada de domínio — crie um `RoleVO` ou um `Permission` em `domain/`.

---

## 10. Validação com Zod

### 10.1 Dois Níveis de Validação

1. **Borda (Server Action)**: mensagens user-facing em pt-BR, foco em formulário.
2. **Profundidade (Use Case)**: limites de domínio, mensagens técnicas (ainda em pt-BR no caso deste repo).

A duplicação é **intencional**. Ambas devem passar; a segunda é defesa em caso de alguém invocar o use case sem passar pela action.

### 10.2 Schemas Recomendados

```ts
import { z } from "zod";

export const createContactSchema = z.object({
  name: z
    .string({ required_error: "Nome é obrigatório." })
    .min(2, "Nome deve ter pelo menos 2 caracteres.")
    .max(120, "Nome excede 120 caracteres."),
  email: z
    .string()
    .email("Email inválido.")
    .optional()
    .nullable()
    .or(z.literal("").transform(() => null)),
  phone: z.string().max(40, "Telefone excede 40 caracteres.").optional().nullable(),
  company: z.string().max(120, "Empresa excede 120 caracteres.").optional().nullable(),
  tags: z.array(z.string().min(1).max(32)).max(20).optional(),
});
```

### 10.3 Validadores Customizados

```ts
// domain/value-objects/cpf.vo.ts
export class CPFVO {
  private constructor(private readonly value: string) {}

  static create(raw: string): CPFVO {
    const digits = raw.replace(/\D/g, "");
    if (digits.length !== 11) {
      throw new ContactValidationError("CPF inválido.", "cpf");
    }
    if (!isValidCpfChecksum(digits)) {
      throw new ContactValidationError("CPF inválido.", "cpf");
    }
    return new CPFVO(digits);
  }

  getValue(): string {
    return this.value;
  }

  format(): string {
    return this.value.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  }
}
```

Integre com Zod via `.refine`:

```ts
export const formWithCpfSchema = z.object({
  cpf: z.string().refine((v) => {
    try {
      CPFVO.create(v);
      return true;
    } catch {
      return false;
    }
  }, "CPF inválido."),
});
```

### 10.4 FormData → input tipado

O `<form action>` do App Router envia `FormData`. Para converter em input tipado, use um helper:

```ts
function parseFormData<T>(fd: FormData, schema: z.ZodType<T>): T {
  const obj: Record<string, unknown> = {};
  fd.forEach((value, key) => {
    // lida com arrays (tags[])
    if (key.endsWith("[]")) {
      const k = key.slice(0, -2);
      obj[k] = Array.isArray(obj[k]) ? [...(obj[k] as unknown[]), value] : [value];
    } else {
      obj[key] = value;
    }
  });
  return schema.parse(obj);
}
```

---

## 11. Observabilidade e Logging

### 11.1 Logging Strategy

**Princípios**:

- Use `console.log/warn/error` com prefixo estruturado (`[domain.action]`).
- Structured logging (JSON) via um `log` helper se o projeto crescer.
- Log contextual: sempre incluir `userId`, IDs relevantes, mas **nunca** PII crua nem senhas.
- Níveis apropriados: `log` (info), `warn`, `error`.

**Template**:

```ts
export async function createContactAction(input: Input): Promise<ActionResult<ContactProps>> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, error: { code: "UNAUTHENTICATED", message: "Sessão expirada." } };
  }

  const userId = session.user.id;
  console.log("[contacts.createAction] start", { userId });

  try {
    const parsed = createInputSchema.parse(input);
    const service = buildService();
    const contact = await service.create.execute({ userId, ...parsed });

    console.log("[contacts.createAction] success", { userId, contactId: contact.id });
    revalidatePath("/contacts");
    return { ok: true, data: contact.toJSON() };
  } catch (err) {
    console.error("[contacts.createAction] failure", { userId, err });
    return { ok: false, error: toActionError(err) };
  }
}
```

### 11.2 Performance

- Para queries potencialmente pesadas, meça com `console.time("<label>")` / `console.timeEnd("<label>")`.
- Use `Prisma` middlewares para logar SQL lento em dev (opcional).
- **N+1**: evite loops que chamam `repo.findById` em sequência; sempre prefira `findManyByIds` batch.

### 11.3 Auditoria

Se precisar de auditoria (quem alterou o quê), adicione:

```prisma
model Contact {
  // ...
  updatedById String?
  updatedBy   User?    @relation("ContactUpdatedBy", fields: [updatedById], references: [id])
}
```

E no use case:

```ts
async execute(input: UpdateContactUseCaseInput): Promise<Contact> {
  const existing = await this.repo.findById(input.id);
  if (!existing) throw new ContactNotFoundError(input.id);
  if (existing.userId !== input.userId) throw new ContactForbiddenError();

  existing.update(/* ... */);
  existing.setUpdatedBy(input.userId); // método na entity
  return this.repo.update(existing);
}
```

---

## 12. Estratégia de Testes

### 12.1 Pirâmide de Testes

```
        /\
       /  \      E2E Tests (10%)
      /    \     - Playwright/Cypress contra Next dev
     /------\    - Banco isolado (docker compose)
    /        \
   / Integration\ Integration Tests (30%)
  /    Tests    \ - Use case real contra banco real
 /--------------\ - Mock só de adapters externos
/                \
/   Unit Tests    \ Unit Tests (60%)
--------------------
- Testam Entities, VOs, Use Cases isoladamente
- Mocks de repos (port)
```

### 12.2 Unit Tests (Use Cases)

```ts
// tests/domains/contacts/application/create-contact.use-case.spec.ts
import { describe, it, expect, vi } from "vitest";
import { CreateContactUseCase } from "@/domains/contacts/application/use-cases/create-contact.use-case";
import { ContactValidationError } from "@/domains/contacts/domain/contact-errors";
import type { IContactRepository } from "@/domains/contacts/application/ports/contact.repository";
import type { Contact } from "@/domains/contacts/domain/contact.entity";

function makeRepoMock(): IContactRepository {
  return {
    findById: vi.fn(),
    findManyByUserId: vi.fn(),
    create: vi.fn(async (c: Contact) => c),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

describe("CreateContactUseCase", () => {
  it("cria contato válido", async () => {
    const repo = makeRepoMock();
    const useCase = new CreateContactUseCase(repo);

    const contact = await useCase.execute({
      userId: "user-1",
      name: "Fulano",
      email: "a@b.com",
    });

    expect(contact.name).toBe("Fulano");
    expect(repo.create).toHaveBeenCalledOnce();
  });

  it("rejeita nome curto", async () => {
    const repo = makeRepoMock();
    const useCase = new CreateContactUseCase(repo);

    await expect(
      useCase.execute({ userId: "user-1", name: "A" }),
    ).rejects.toBeInstanceOf(ContactValidationError);
  });

  it("normaliza tags", async () => {
    const repo = makeRepoMock();
    const useCase = new CreateContactUseCase(repo);

    const contact = await useCase.execute({
      userId: "user-1",
      name: "Fulano",
      tags: ["  VIP ", "vip", "Cliente"],
    });

    expect(contact.tags).toEqual(["vip", "cliente"]);
  });
});
```

### 12.3 Integration Tests

```ts
// tests/domains/contacts/integration/contact.service.spec.ts
import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { prisma } from "@/lib/prisma";
import { ContactService } from "@/domains/contacts/application/services/contact.service";
import { PrismaContactRepository } from "@/domains/contacts/infrastructure/prisma-contact.repository";

describe("ContactService (integration)", () => {
  let userId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: { email: "test@a.com", passwordHash: "x", name: "Test" },
    });
    userId = user.id;
  });

  afterEach(async () => {
    await prisma.contact.deleteMany({ where: { userId } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("cria e lista contact", async () => {
    const service = new ContactService(new PrismaContactRepository());
    const created = await service.create.execute({ userId, name: "Fulano" });
    const list = await service.list.execute({ userId });

    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(created.id);
  });

  it("aplica filtro por tag", async () => {
    const service = new ContactService(new PrismaContactRepository());
    await service.create.execute({ userId, name: "A", tags: ["vip"] });
    await service.create.execute({ userId, name: "B", tags: ["cold"] });

    const filtered = await service.list.execute({
      userId,
      filters: { tag: "vip" },
    });
    expect(filtered).toHaveLength(1);
    expect(filtered[0].name).toBe("A");
  });
});
```

### 12.4 E2E Tests

```ts
// tests/e2e/contacts.spec.ts (Playwright)
import { test, expect } from "@playwright/test";

test.describe("Contacts flow", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[name="email"]', "test@a.com");
    await page.fill('input[name="password"]', "password");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL("/contacts");
  });

  test("cria contato via form", async ({ page }) => {
    await page.click("text=Novo contato");
    await page.fill('input[name="name"]', "Fulano de Tal");
    await page.fill('input[name="email"]', "fulano@example.com");
    await page.click('button[type="submit"]');

    await expect(page.locator("text=Fulano de Tal")).toBeVisible();
  });

  test("exibe erro de validação inline", async ({ page }) => {
    await page.click("text=Novo contato");
    await page.fill('input[name="name"]', "A");
    await page.click('button[type="submit"]');

    await expect(page.locator("text=Nome deve ter pelo menos 2 caracteres.")).toBeVisible();
  });
});
```

---

## 13. Escalabilidade

### 13.1 Caching

- **App Router cache**: use `revalidatePath` / `revalidateTag` em cada mutation.
- **Unstable cache**: para queries pesadas, envolva o use case em `unstable_cache`:

  ```ts
  import { unstable_cache } from "next/cache";

  export async function listContactsCached(userId: string) {
    return unstable_cache(
      async () => {
        const service = new ContactService(new PrismaContactRepository());
        const contacts = await service.list.execute({ userId });
        return contacts.map((c) => c.toJSON());
      },
      [`contacts:${userId}`],
      { tags: [`contacts:${userId}`], revalidate: 60 },
    )();
  }
  ```

- **Invalidação**: após mutation, chame `revalidateTag("contacts:<userId>")`.

### 13.2 Batch e N+1

- **Sempre prefira `findMany` sobre loops de `findUnique`**.
- Se precisar de DataLoader-like, use o padrão request-scoped dentro do RSC: carregue tudo uma vez na página, não por componente.

### 13.3 Paginação

Quando uma lista crescer, adicione cursor-based pagination ao repo:

```ts
export interface IContactRepository {
  findPageByUserId(
    userId: string,
    opts: { cursor?: string; take: number; filters?: ListContactsFilters },
  ): Promise<{ items: Contact[]; nextCursor: string | null }>;
}
```

### 13.4 Transações

Use `prisma.$transaction` para múltiplas writes atômicas:

```ts
export class CommitImportDraftUseCase {
  constructor(
    private readonly draftRepo: IImportDraftRepository,
    private readonly contactRepo: IContactRepository,
  ) {}

  async execute(input: { draftId: string; userId: string }): Promise<void> {
    const draft = await this.draftRepo.findById(input.draftId);
    if (!draft) throw new ImportDraftNotFoundError(input.draftId);
    if (draft.userId !== input.userId) throw new ImportDraftForbiddenError();

    draft.commit();

    await prisma.$transaction(async (tx) => {
      await this.draftRepo.update(draft, tx);
      for (const row of draft.getRows()) {
        const contact = Contact.create({
          id: randomUUID(),
          userId: input.userId,
          name: String(row.payload.name),
          // ...
        });
        await this.contactRepo.create(contact, tx);
      }
    });
  }
}
```

(Exige que os repos aceitem um `tx?: Prisma.TransactionClient` opcional.)

---

## 14. Migration Guide

### 14.1 Migrar Código Flat para DDD Híbrido

**Estrutura Antiga** (flat):

```
src/app/contacts/
├── page.tsx
├── actions.ts
└── lib/
    ├── repo.ts
    └── types.ts
```

**Estrutura Nova** (DDD):

```
src/domains/contacts/
├── domain/
├── application/
├── infrastructure/
└── presentation/
```

**Passo a Passo**:

1. **Criar estrutura de pastas DDD**:

   ```bash
   mkdir -p src/domains/contacts/{domain,application/{ports,use-cases,services},infrastructure/mappers,presentation/actions}
   ```

2. **Mover arquivos existentes**:

   | Arquivo Antigo                  | Destino Novo                                                              |
   | ------------------------------- | ------------------------------------------------------------------------- |
   | `lib/types.ts`                  | `domain/contact.types.ts`                                                 |
   | `lib/repo.ts` (Prisma)          | `infrastructure/prisma-contact.repository.ts`                             |
   | `lib/repo.ts` (interface)       | `application/ports/contact.repository.ts`                                 |
   | `actions.ts`                    | `presentation/actions/contact.actions.ts`                                 |
   | Lógica de negócio em action     | extrair para `application/use-cases/*.use-case.ts` e para `domain/*.entity.ts` |

3. **Criar Domain Layer** (nova):

   ```ts
   // domain/contact.entity.ts
   export class Contact {
     // Mover lógica de negócio dos helpers/utils do antigo code
   }
   ```

4. **Criar Ports** (interfaces):

   ```ts
   // application/ports/contact.repository.ts
   export interface IContactRepository { /* ... */ }
   ```

5. **Implementar port no repo concreto**:

   ```ts
   // infrastructure/prisma-contact.repository.ts
   export class PrismaContactRepository implements IContactRepository { /* ... */ }
   ```

6. **Criar Service agregador**:

   ```ts
   // application/services/contact.service.ts
   export class ContactService {
     readonly create: CreateContactUseCase;
     // ...
     constructor(repo: IContactRepository) {
       this.create = new CreateContactUseCase(repo);
     }
   }
   ```

7. **Reescrever Server Actions**:

   ```ts
   "use server";
   export async function createContactAction(input: Input): Promise<ActionResult<ContactProps>> {
     const session = await auth();
     // ...
   }
   ```

8. **Atualizar imports**:

   ```bash
   # Use refactor do IDE ou ast-grep
   # De:  @/lib/contacts/...
   # Para: @/domains/contacts/application/... | .../domain/... | .../infrastructure/...
   ```

9. **Adicionar barrel export**:

   ```ts
   // src/domains/contacts/index.ts
   export {
     createContactAction,
     updateContactAction,
     deleteContactAction,
     listContactsAction,
     searchContactsAction,
   } from "./presentation/actions/contact.actions";
   export type { ActionResult, ActionError } from "./presentation/actions/contact.actions";
   ```

10. **Validar**:

    ```bash
    npm run build
    npm run lint
    npm run test
    ```

### 14.2 Checklist de Migração

- [ ] Criar estrutura de pastas DDD em `src/domains/<domain>/`.
- [ ] Mover arquivos para camadas corretas.
- [ ] Criar Domain Layer (entities, value objects, errors).
- [ ] Criar interfaces (ports) para repositories.
- [ ] Implementar ports nos repositories concretos.
- [ ] Criar use cases em arquivos separados.
- [ ] Criar Service agregador.
- [ ] Reescrever Server Actions seguindo template canônico.
- [ ] Atualizar imports em todos os arquivos.
- [ ] Adicionar `index.ts` barrel com API pública.
- [ ] Criar glossário de domínio (`<domain>-domain.md`, opcional).
- [ ] Executar testes unitários.
- [ ] Executar testes de integração.
- [ ] Executar testes E2E.
- [ ] Validar build de produção (`npm run build`).
- [ ] Code review da migração.

### 14.3 Troubleshooting Comum

**Problema**: "Classes are not serializable" ao retornar da Server Action.

**Solução**: nunca retorne a entity direta. Use `entity.toJSON()` ou um DTO.

```ts
// Antes
return { ok: true, data: contact };

// Depois
return { ok: true, data: contact.toJSON() };
```

**Problema**: Prisma client importado em Client Component.

**Solução**: adicione `import "server-only";` no topo do repository, e certifique-se de que só Server Actions / RSCs importam o domínio.

**Problema**: `auth()` retorna `null` em RSC mas funciona em action.

**Solução**: confirme que o middleware de Auth.js está ativo e que a sessão persiste via cookie. Evite chamar `auth()` em Edge runtime se algum callback toca Prisma.

**Problema**: testes quebrados após migração.

**Solução**: atualize mocks para usar a **interface (port)** em vez da classe concreta:

```ts
// Antes
const repo = mockDeep<PrismaContactRepository>();

// Depois
const repo: IContactRepository = { findById: vi.fn(), /* ... */ };
```

**Problema**: dois domínios precisam se conhecer (ex.: `import-drafts` cria `contacts`).

**Solução**: crie um ACL em `import-drafts/infrastructure/acl/contacts-acl.ts` que importa **apenas o Service público** do outro domínio. Nunca importe entities/repos de outro domínio diretamente.

---

## Resumo Executivo

Este guia define uma arquitetura **DDD Híbrida** para o servidor/domínio deste repositório que combina:

- **Domain-Driven Design**: foco no domínio de negócio com Entities, Aggregates, Value Objects e Ubiquitous Language.
- **Hexagonal Architecture**: isolamento do core através de Ports (interfaces) e Adapters (implementações).
- **Clean Architecture**: dependências apontam sempre para dentro (Domain é o centro).
- **Layered Architecture**: separação clara entre Domain, Application, Infrastructure e Presentation.

### Estrutura de Camadas

```
Presentation Layer (Server Actions, RSC, Client UI)
      ↓ depende de
Infrastructure Layer (Prisma Repos, Mappers, External Adapters)
      ↓ depende de
Application Layer (Use Cases, Ports, DTOs, Services)
      ↓ depende de
Domain Layer (Entities, Aggregates, Value Objects, Errors)
      ↓ depende de
     NADA (Pure Business Logic)
```

### Regras de Ouro

1. **Domain não depende de nada** — zero imports de `next`, `prisma`, `auth`, `zod`.
2. **Um Aggregate por transação** — consistência dentro, eventual fora.
3. **Erros específicos por domínio** — `static readonly code` em SCREAMING_SNAKE_CASE; normalização apenas na borda.
4. **ActionResult<T> obrigatório** — toda Server Action retorna `{ ok: true; data } | { ok: false; error }`.
5. **Repository sempre tem Port** — interface em `application/ports/`, implementação em `infrastructure/`.
6. **`auth()` na primeira linha útil** — nunca aceite `userId` de input do cliente.
7. **Plain data na borda** — `entity.toJSON()`, nunca a classe.
8. **`revalidatePath` após mutação** — não deixe a UI com cache velho.
9. **`import "server-only"` no que é servidor** — impede leak para o client.
10. **Ubiquitous Language** — código reflete linguagem do negócio.

### Templates Disponíveis

- Entity (Domain Layer)
- Value Object (Domain Layer)
- Aggregate (Domain Layer)
- Domain Error (Domain Layer)
- Use Case (Application Layer)
- Repository Port (Application Layer)
- Zod Schema (Application / Presentation)
- Application Service (Application Layer)
- Prisma Repository (Infrastructure Layer)
- Mapper (Infrastructure Layer)
- ACL Adapter (Infrastructure Layer)
- Server Action (Presentation Layer)
- `ActionResult<T>` (Presentation Layer)
- Unit Test (Use Case com repo mockado)
- Integration Test (Service contra Prisma real)
- E2E Test (Playwright contra Next)

---

**Documento versão 3.0 — Arquitetura DDD Híbrida para Next.js App Router + Prisma + Auth.js**

_Este documento é a fonte única de verdade para a estrutura de servidor do repositório. Templates usam `Contact` (domínio existente em `src/domains/contacts/`) e `ImportDraft` (domínio do desafio) como exemplos concretos._
