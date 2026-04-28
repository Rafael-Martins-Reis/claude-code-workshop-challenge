import { defineConfig } from 'cypress';
import { PrismaClient, Prisma } from '@prisma/client';
import { faker } from '@faker-js/faker';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();

/**
 * Nome do model Prisma (ex: 'user', 'contact'). Derivado automaticamente de `prisma.$Model`.
 */
type PrismaModelName = Prisma.ModelName extends infer M
  ? M extends string
    ? Uncapitalize<M>
    : never
  : never;

/**
 * Nome de operação Prisma suportada via task genérica.
 * Mantemos apenas o subset que faz sentido em seed/cleanup de teste.
 */
type PrismaOperation =
  | 'create'
  | 'createMany'
  | 'update'
  | 'updateMany'
  | 'upsert'
  | 'delete'
  | 'deleteMany'
  | 'findUnique'
  | 'findFirst'
  | 'findMany'
  | 'count';

/**
 * Payload tipado da task `prismaQuery`.
 * `args` é deixado genérico porque o shape varia por (model × operation) — o helper
 * que monta o payload é quem deve manter a tipagem correta de cada caso.
 */
export interface PrismaQueryPayload<
  M extends PrismaModelName = PrismaModelName,
  O extends PrismaOperation = PrismaOperation,
> {
  model: M;
  operation: O;
  args: unknown;
}

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:7003',
    specPattern: 'cypress/e2e/**/*.cy.ts',
    supportFile: 'cypress/support/e2e.ts',
    fixturesFolder: 'cypress/fixtures',
    video: false,
    screenshotOnRunFailure: true,
    defaultCommandTimeout: 8000,
    retries: { runMode: 1, openMode: 0 },
    setupNodeEvents(on) {
      on('task', {
        async setupBaseEnvironment() {
          const email = `e2e-${faker.string.alphanumeric(10).toLowerCase()}@example.com`;
          const password = 'Test@12345';
          const passwordHash = await bcrypt.hash(password, 10);
          const user = await prisma.user.create({
            data: {
              email,
              name: 'E2E User',
              passwordHash,
            },
          });
          return { email, password, userId: user.id };
        },

        async deleteUserByEmail(email: string) {
          await prisma.user.deleteMany({ where: { email } });
          return null;
        },

        /**
         * Task Prisma genérica. Faz roteamento tipado de `(model, operation, args)`
         * para o delegate correspondente. Um só ponto de I/O com o banco — todos os
         * helpers de seed/cleanup vivem em `cypress/support/api/` e chamam este task.
         */
        /**
         * Gera um arquivo CSV com tamanho definido em MB no diretório de fixtures.
         * Usado para testar validação de tamanho (IMPORT_FILE_TOO_LARGE) sem commitar
         * binários pesados no repositório.
         */
        async writeCsvFixture({
          relativePath,
          sizeMb,
        }: {
          relativePath: string;
          sizeMb: number;
        }) {
          const fixturesDir = path.join(process.cwd(), 'cypress', 'fixtures');
          const fullPath = path.join(fixturesDir, relativePath);
          // Garante que o diretório pai existe
          fs.mkdirSync(path.dirname(fullPath), { recursive: true });

          const targetBytes = sizeMb * 1024 * 1024;
          // Cabeçalho CSV + linhas repetidas até atingir o tamanho alvo
          const header = 'Nome,Email,Telefone\n';
          const row = 'Linha Padding,padding@example.com,+55 11 90000-0000\n';
          const rowCount = Math.ceil((targetBytes - header.length) / row.length);

          const stream = fs.createWriteStream(fullPath);
          stream.write(header);
          for (let i = 0; i < rowCount; i++) {
            stream.write(row);
          }
          await new Promise<void>((resolve, reject) => {
            stream.end((err?: Error | null) => (err ? reject(err) : resolve()));
          });

          const stat = fs.statSync(fullPath);
          return { path: fullPath, bytes: stat.size };
        },

        async prismaQuery(payload: PrismaQueryPayload) {
          const delegate = prisma[payload.model as keyof PrismaClient];
          if (!delegate || typeof delegate !== 'object') {
            throw new Error(`[prismaQuery] modelo desconhecido: ${payload.model}`);
          }
          const fn = (delegate as Record<string, unknown>)[payload.operation];
          if (typeof fn !== 'function') {
            throw new Error(
              `[prismaQuery] operação ${payload.operation} indisponível em ${payload.model}`,
            );
          }
          return await (fn as (args: unknown) => Promise<unknown>).call(delegate, payload.args);
        },
      });
    },
  },
});
