import type { TestCredentials } from '../support/commands';
import {
  uploadCsvFixture,
  uploadCsvFile,
  clickCommitImport,
} from '../support/actions/imports.actions';
import {
  assertImportCounters,
  assertDropzoneError,
  assertToastError,
  assertOnContactsPage,
  assertOnImportPage,
  assertImportSuccessBanner,
  assertPreviewTableVisible,
} from '../support/assertions/imports.assertions';
import { assertContactCount } from '../support/assertions/contacts.assertions';
import {
  countContactsForUser,
  writeLargeCsvFixture,
  assertDraftStatus,
} from '../support/api/imports.api';

describe('Imports — CSV flow E2E', () => {
  let credentials: TestCredentials;

  before(() => {
    cy.task<TestCredentials>('setupBaseEnvironment').then((creds) => {
      credentials = creds;
      Cypress.env('credentials', creds);
    });
  });

  beforeEach(() => {
    cy.loginProgrammatic(credentials);
    // Limpa contatos e drafts do usuário antes de cada teste para garantir estado isolado.
    // O after() apaga o user inteiro ao final da suite, mas entre testes precisamos de
    // estado limpo porque o happy path cria 3 contatos que afetariam o teste de rollback.
    cy.then(() => {
      if (!credentials?.userId) return;
      cy.task('prismaQuery', {
        model: 'contact',
        operation: 'deleteMany',
        args: { where: { userId: credentials.userId } },
      });
      cy.task('prismaQuery', {
        model: 'importDraft',
        operation: 'deleteMany',
        args: { where: { userId: credentials.userId } },
      });
    });
    cy.visit('/contacts/import');
  });

  after(() => {
    if (credentials?.email) {
      cy.task('deleteUserByEmail', credentials.email);
    }
  });

  // ─── Teste 1: Happy path ──────────────────────────────────────────────────

  it('importa 3 contatos válidos a partir de CSV com headers em pt-BR (happy path)', () => {
    // Upload da fixture com headers pt-BR para exercitar o autodetect de mapping
    uploadCsvFixture({ fixture: 'imports/valid-3.csv' });

    // Aguarda os contadores aparecerem (indica que o draft foi criado e a preview carregada)
    assertImportCounters({ valid: 3, invalid: 0, conflict: 0 });

    // Tabela de preview visível com as 3 linhas
    assertPreviewTableVisible();

    // Confirma importação
    clickCommitImport();

    // Após commit, o container redireciona para /contacts?imported=3
    assertOnContactsPage();
    assertImportSuccessBanner();

    // Lista deve ter exatamente os 3 contatos importados
    assertContactCount(3);
  });

  // ─── Teste 2: Arquivo > 2MB ───────────────────────────────────────────────

  it('rejeita arquivo CSV acima de 2MB com IMPORT_FILE_TOO_LARGE', () => {
    // Gera a fixture em runtime para não commitar binário pesado no repo
    writeLargeCsvFixture({ relativePath: 'imports/too-large.csv', sizeMb: 3 }).then(
      ({ path: filePath }) => {
        // Upload via caminho absoluto (fixture gerada fora do diretório padrão de fixtures)
        uploadCsvFile({ filePath });

        // Erro deve aparecer inline no dropzone, não como toast global
        assertDropzoneError({ code: 'IMPORT_FILE_TOO_LARGE' });

        // Não redireciona — ainda na página de import
        assertOnImportPage();
      },
    );
  });

  // ─── Teste 3: Atomicidade — dup email no CSV → rollback total ────────────

  it('commit com email duplicado no CSV retorna IMPORT_COMMIT_FAILED e faz rollback (zero contatos persistidos)', () => {
    // Estado inicial: nenhum contato para este usuário
    countContactsForUser({ userId: credentials.userId }).should('eq', 0);

    // Upload do CSV com 3 linhas — 2 delas com o mesmo email
    // O RowValidationService NÃO detecta dup-in-CSV (proposital),
    // então os contadores mostram valid:3, invalid:0, conflict:0
    uploadCsvFixture({ fixture: 'imports/duplicate-email.csv' });

    assertImportCounters({ valid: 3, invalid: 0, conflict: 0 });

    // Commit dispara a transação — a 2ª linha viola @@unique([userId, email]),
    // fazendo prisma.$transaction rolar back TUDO
    clickCommitImport();

    // Toast de erro com o código específico de commit falho
    assertToastError({ code: 'IMPORT_COMMIT_FAILED' });

    // URL permanece em /contacts/import — sem redirect
    assertOnImportPage();

    // Zero contatos persistidos — prova do rollback total
    countContactsForUser({ userId: credentials.userId }).should('eq', 0);

    // Draft permanece PENDING — prova que a transação não marcou como COMMITTED
    assertDraftStatus({ userId: credentials.userId, expectedStatus: 'PENDING' });
  });
});
