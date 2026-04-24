/// <reference types="cypress" />

export interface ContactFormData {
  name: string;
  email: string;
  phone?: string;
}

export function openCreateContactDialog(): void {
  cy.get('[data-cy=contacts-create-button]').click();
  cy.get('[data-cy=contact-form-dialog]').should('be.visible');
}

export function fillContactForm(data: ContactFormData): void {
  cy.get('[data-cy=contact-form-name]').clear().type(data.name);
  cy.get('[data-cy=contact-form-email]').clear().type(data.email);
  if (data.phone) {
    cy.get('[data-cy=contact-form-phone]').clear().type(data.phone);
  }
}

export function submitContactForm(): void {
  cy.get('[data-cy=contact-form-submit]').click();
}

export function clickEditContact({ index }: { index: number }): void {
  cy.get('[data-cy=contact-row]').eq(index).find('[data-cy=contact-edit-button]').click();
  cy.get('[data-cy=contact-form-dialog]').should('be.visible');
}

export function clickDeleteContact({ index }: { index: number }): void {
  cy.get('[data-cy=contact-row]').eq(index).find('[data-cy=contact-delete-button]').click();
  cy.get('[data-cy=contact-delete-confirm-dialog]').should('be.visible');
}

export function confirmDelete(): void {
  cy.get('[data-cy=contact-delete-confirm-button]').click();
  // <dialog> nativo permanece no DOM; checamos o fechamento pela ausência
  // do atributo `open`, que é o que `close()` remove.
  cy.get('[data-cy=contact-delete-confirm-dialog]').should('not.have.attr', 'open');
}
