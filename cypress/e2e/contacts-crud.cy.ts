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

describe('Contacts — CRUD', () => {
  let credentials: TestCredentials;

  before(() => {
    cy.task<TestCredentials>('setupBaseEnvironment').then((creds) => {
      credentials = creds;
      Cypress.env('credentials', creds);
    });
  });

  beforeEach(() => {
    cy.loginProgrammatic(credentials);
    cy.visit('/contacts');
  });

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
    fillContactForm({
      name: 'Ada Byron Lovelace',
      email: 'ada@example.com',
    });
    submitContactForm();

    assertContactIsVisible({ name: 'Ada Byron Lovelace' });

    clickDeleteContact({ index: 0 });
    confirmDelete();

    assertContactIsNotVisible({ name: 'Ada Byron Lovelace' });
    assertContactCount(0);
  });

  it('bloqueia email inválido (validation failure)', () => {
    openCreateContactDialog();
    fillContactForm({
      name: 'Grace Hopper',
      email: 'not-an-email',
    });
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
