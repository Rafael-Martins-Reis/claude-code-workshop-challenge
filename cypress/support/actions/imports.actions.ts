/// <reference types="cypress" />

/**
 * Faz upload de uma fixture CSV no dropzone via selectFile (sem drag-and-drop real).
 * Parâmetro `fixture` é relativo a cypress/fixtures (ex: 'imports/valid-3.csv').
 */
export function uploadCsvFixture({ fixture }: { fixture: string }): void {
  cy.log(`[imports] upload fixture: ${fixture}`);
  cy.get('[data-cy=import-dropzone-input]').selectFile(`cypress/fixtures/${fixture}`, {
    force: true,
  });
}

/**
 * Faz upload de um arquivo CSV via caminho absoluto no sistema de arquivos.
 * Usado quando a fixture é gerada em runtime (ex: arquivo > 2MB).
 */
export function uploadCsvFile({ filePath }: { filePath: string }): void {
  cy.log(`[imports] upload file from path: ${filePath}`);
  cy.get('[data-cy=import-dropzone-input]').selectFile(filePath, {
    force: true,
  });
}

/**
 * Clica no botão de confirmar importação e aguarda que ele fique habilitado primeiro.
 */
export function clickCommitImport(): void {
  cy.log('[imports] click commit import');
  cy.get('[data-cy=import-commit-button]').should('not.be.disabled').click();
}

/**
 * Clica no botão de descartar o draft atual.
 */
export function clickDiscardImport(): void {
  cy.log('[imports] click discard import');
  cy.get('[data-cy=import-discard-button]').click();
}

/**
 * Clica no botão "Importar novo CSV" que aparece quando há um draft ativo.
 */
export function clickRestartImport(): void {
  cy.log('[imports] click restart import');
  cy.get('[data-cy=import-restart-button]').click();
}
