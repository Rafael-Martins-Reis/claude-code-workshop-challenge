/// <reference types="cypress" />

/**
 * Conta quantos contatos existem para um userId via prismaQuery genérica.
 * Usado para provar que o rollback de commit não persistiu nenhum registro.
 */
export function countContactsForUser({
  userId,
}: {
  userId: string;
}): Cypress.Chainable<number> {
  cy.log(`[imports] count contacts for userId=${userId}`);
  return cy.task<number>('prismaQuery', {
    model: 'contact',
    operation: 'count',
    args: { where: { userId } },
  });
}

/**
 * Busca o draft mais recente do userId e verifica que o status bate com o esperado.
 * Wrapping em cy.wrap garante que as asserções subsequentes funcionam na chainable.
 * Usado para provar que, após um commit com rollback, o draft permanece PENDING.
 */
export function assertDraftStatus({
  userId,
  expectedStatus,
}: {
  userId: string;
  expectedStatus: string;
}): void {
  cy.log(`[imports] assert draft status=${expectedStatus} for userId=${userId}`);
  cy.task<{ status: string } | null>('prismaQuery', {
    model: 'importDraft',
    operation: 'findFirst',
    args: {
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { status: true },
    },
  }).then((result) => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    expect(result).to.not.be.null;
    expect((result as { status: string }).status).to.eq(expectedStatus);
  });
}

/**
 * Gera um arquivo CSV com tamanho em MB no diretório de fixtures do Cypress.
 * Retorna o caminho relativo dentro de cypress/fixtures para uso em cy.fixture / selectFile.
 */
export function writeLargeCsvFixture({
  relativePath,
  sizeMb,
}: {
  relativePath: string;
  sizeMb: number;
}): Cypress.Chainable<{ path: string; bytes: number }> {
  cy.log(`[imports] write large CSV fixture: ${relativePath} (${sizeMb}MB)`);
  return cy.task<{ path: string; bytes: number }>('writeCsvFixture', {
    relativePath,
    sizeMb,
  });
}
