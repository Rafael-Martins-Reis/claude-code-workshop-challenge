/// <reference types="cypress" />

import type { Prisma } from '@prisma/client';

/**
 * Shape de uma linha de Contact pronta para `prisma.contact.createMany`.
 * Tipo derivado direto do Prisma — se o schema mudar, compilação quebra aqui.
 */
export type SeedContactRow = Prisma.ContactCreateManyInput;

/**
 * Gera N contatos determinísticos (`Contact ${i}` / `contact-${i}@example.com`) para o userId informado.
 * Evita `faker` no contexto Electron do Cypress — dados previsíveis, testes estáveis.
 */
export function buildSeedContactRows({
  userId,
  count,
  startAt = 1,
}: {
  userId: string;
  count: number;
  startAt?: number;
}): SeedContactRow[] {
  return Array.from({ length: count }, (_, idx) => {
    const i = startAt + idx;
    return {
      userId,
      name: `Contact ${i}`,
      email: `contact-${i}@example.com`,
      phone: `+55 11 90000-${String(i).padStart(4, '0')}`,
    };
  });
}

/**
 * Popula contatos para um usuário via `cy.task('prismaQuery', ...)`.
 * Único caminho para seed — a spec não chama Prisma nem task específica direto.
 */
export function seedContacts({
  userId,
  count,
  startAt = 1,
}: {
  userId: string;
  count: number;
  startAt?: number;
}): Cypress.Chainable<Prisma.BatchPayload> {
  cy.log(`[contacts] seed ${count} contatos (userId=${userId}, startAt=${startAt})`);
  const rows = buildSeedContactRows({ userId, count, startAt });
  return cy.task<Prisma.BatchPayload>('prismaQuery', {
    model: 'contact',
    operation: 'createMany',
    args: { data: rows } satisfies Prisma.ContactCreateManyArgs,
  });
}

/**
 * Seeda um único contato com email específico — cenário de duplicidade (EMAIL_ALREADY_USED).
 */
export function seedContactWithEmail({
  userId,
  email,
  name = 'Seeded Contact',
}: {
  userId: string;
  email: string;
  name?: string;
}): Cypress.Chainable<Prisma.BatchPayload> {
  cy.log(`[contacts] seed contato com email=${email}`);
  const rows: SeedContactRow[] = [
    {
      userId,
      name,
      email,
      phone: '+55 11 90000-0000',
    },
  ];
  return cy.task<Prisma.BatchPayload>('prismaQuery', {
    model: 'contact',
    operation: 'createMany',
    args: { data: rows } satisfies Prisma.ContactCreateManyArgs,
  });
}
