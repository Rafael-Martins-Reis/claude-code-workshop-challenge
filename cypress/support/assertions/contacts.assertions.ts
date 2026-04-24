/// <reference types="cypress" />

export function assertContactIsVisible({ name }: { name: string }): void {
  cy.get('[data-cy=contacts-list]')
    .find('[data-cy=contact-row]')
    .contains(name)
    .should('be.visible');
}

export function assertContactIsNotVisible({ name }: { name: string }): void {
  // A lista pode nem existir (empty-state). Checamos direto que nenhum
  // `contact-row` contém o nome — cobre lista vazia e lista com outros itens.
  cy.contains('[data-cy=contact-row]', name).should('not.exist');
}

export function assertContactCount(count: number): void {
  if (count === 0) {
    cy.get('[data-cy=contacts-empty-state]').should('be.visible');
    return;
  }
  cy.get('[data-cy=contacts-list]')
    .find('[data-cy=contact-row]')
    .should('have.length', count);
}

export function assertFormError({ field, code }: { field: string; code: string }): void {
  cy.get(`[data-cy=contact-form-error-${field}]`)
    .should('be.visible')
    .and('have.attr', 'data-error-code', code);
}

export function assertToastError({ code }: { code: string }): void {
  cy.get('[data-cy=toast-error]')
    .should('be.visible')
    .and('have.attr', 'data-error-code', code);
}
