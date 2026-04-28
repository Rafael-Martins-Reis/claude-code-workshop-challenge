/// <reference types="cypress" />

/**
 * Valida os contadores de preview: válidos, inválidos e conflitos.
 * Aguarda os badges ficarem visíveis antes de checar os valores.
 */
export function assertImportCounters({
  valid,
  invalid,
  conflict,
}: {
  valid: number;
  invalid: number;
  conflict: number;
}): void {
  cy.log(`[imports] assert counters: valid=${valid}, invalid=${invalid}, conflict=${conflict}`);
  cy.get('[data-cy=import-counter-valid]')
    .should('be.visible')
    .and('contain.text', String(valid));
  cy.get('[data-cy=import-counter-invalid]')
    .should('be.visible')
    .and('contain.text', String(invalid));
  cy.get('[data-cy=import-counter-conflict]')
    .should('be.visible')
    .and('contain.text', String(conflict));
}

/**
 * Valida que o elemento de erro inline do dropzone está visível com o código esperado.
 * Usado para erros de upload: IMPORT_FILE_TOO_LARGE, IMPORT_INVALID_MIME, IMPORT_INVALID_CSV.
 */
export function assertDropzoneError({ code }: { code: string }): void {
  cy.log(`[imports] assert dropzone error: ${code}`);
  cy.get('[data-cy=import-error]')
    .should('be.visible')
    .and('have.attr', 'data-error-code', code);
}

/**
 * Valida que o toast de erro global está visível com o código esperado.
 * Usado para erros de commit/mapping: IMPORT_COMMIT_FAILED, IMPORT_MAPPING_INCOMPLETE.
 */
export function assertToastError({ code }: { code: string }): void {
  cy.log(`[imports] assert toast error: ${code}`);
  cy.get('[data-cy=toast-error]')
    .should('be.visible')
    .and('have.attr', 'data-error-code', code);
}

/**
 * Valida que a URL atual é /contacts (com ou sem query params de import).
 */
export function assertOnContactsPage(): void {
  cy.log('[imports] assert on /contacts page');
  cy.url().should('include', '/contacts').and('not.include', '/import');
}

/**
 * Valida que a URL atual ainda é /contacts/import (sem redirect).
 */
export function assertOnImportPage(): void {
  cy.log('[imports] assert on /contacts/import page');
  cy.url().should('include', '/contacts/import');
}

/**
 * Valida que o banner de sucesso pós-import está visível em /contacts.
 */
export function assertImportSuccessBanner(): void {
  cy.log('[imports] assert import success banner visible');
  cy.get('[data-cy=import-success-banner]').should('be.visible');
}

/**
 * Valida que a tabela de preview está visível com pelo menos uma linha.
 */
export function assertPreviewTableVisible(): void {
  cy.log('[imports] assert preview table visible');
  cy.get('[data-cy=import-preview-table]').should('be.visible');
  cy.get('[data-cy=import-preview-row]').should('have.length.at.least', 1);
}
