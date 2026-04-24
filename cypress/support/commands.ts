/// <reference types="cypress" />

export interface TestCredentials {
  email: string;
  password: string;
  userId: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Cypress {
    interface Chainable {
      /**
       * Realiza login via POST direto na rota do NextAuth (credentials provider).
       * Não navega pela tela de login. Grava o cookie de sessão.
       */
      loginProgrammatic(credentials: TestCredentials): Chainable<void>;
    }
  }
}

Cypress.Commands.add('loginProgrammatic', (credentials: TestCredentials) => {
  cy.session(
    credentials.email,
    () => {
      cy.request('GET', '/api/auth/csrf').then((csrfRes) => {
        const csrfToken = csrfRes.body.csrfToken as string;
        cy.request({
          method: 'POST',
          url: '/api/auth/callback/credentials',
          form: true,
          followRedirect: false,
          body: {
            csrfToken,
            email: credentials.email,
            password: credentials.password,
            redirect: 'false',
            json: 'true',
          },
        });
      });
    },
    {
      validate() {
        cy.request('/api/auth/session').its('body.user.email').should('eq', credentials.email);
      },
    },
  );
});

export {};
