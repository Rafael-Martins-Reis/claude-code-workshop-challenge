---
name: commit
description: Gera commit no padrão do time
---

# Skill: commit

Gera mensagem de commit no padrão **Conventional Commits** usado pelo time, em **pt-BR**, e cria o commit.

## Formato

```
<tipo>(<escopo>): <assunto imperativo em pt-BR, até 60 chars>

- <bullet 1: mudança relevante>
- <bullet 2: mudança relevante>
- <bullet N>
```

## Tipos aceitos

- `feat` — nova funcionalidade visível ao usuário.
- `fix` — correção de bug.
- `refactor` — mudança interna sem alterar comportamento.
- `chore` — build, config, dependências, CI, ferramental.
- `docs` — só documentação (incluindo `ai/*.md`, `CHALLENGE.md`).
- `test` — só testes (Cypress, unit).
- `perf` — melhoria de performance com evidência.

## Escopo

= domínio tocado ou área afetada. Em ordem de preferência:

1. Nome do domínio: `feat(imports): ...`, `fix(contacts): ...`.
2. Área transversal: `chore(cypress): ...`, `docs(structure): ...`, `refactor(auth): ...`.
3. Nada quando realmente transversal — raro, justifique.

Um commit = um escopo. Se tocou dois domínios, abra dois commits.

## Assunto

- Imperativo, pt-BR: "adiciona", "corrige", "remove", "extrai", "renomeia".
- Sem ponto final.
- Máximo 60 caracteres.
- Sem emoji.
- Sem "O que você vai aprender", sem pedagogia.

## Body

- Bullets. 1 linha cada.
- **Por que** a mudança existe, não o que mudou (o diff já mostra).
- Referencie código afetado quando ajuda (`src/domains/imports/application/...`).
- Menciona breaking change com `BREAKING CHANGE:` em linha própria.

## Exemplos bons

```
feat(imports): adiciona dry-run de import de CSV

- grava ImportDraft com raw rows e mapping autodetectado
- preview server-side das primeiras 20 linhas com contadores
- commit em transação Prisma única
```

```
fix(contacts): corrige email duplicado retornando 500

- use case valida unicidade antes do insert
- Server Action mapeia EMAIL_ALREADY_USED para toast
```

```
chore(cypress): configura login programático e tasks de seed
```

## Exemplos ruins

- `feat: adiciona coisas` — vago, sem escopo.
- `Adicionada feature de import` — passado, não imperativo.
- `feat(imports): Implementa toda a funcionalidade completa de import de CSV com dry-run e preview` — passou de 60 chars, redundante.
- `feat(imports): 🚀 import rocket` — sem emoji.

## Processo

1. Roda `git status` e `git diff --staged` (e `git diff` se nada staged).
2. Identifica **um** tipo + **um** escopo.
3. Redige assunto + body.
4. Mostra a mensagem e pergunta "commit?". Só commita após confirmação explícita do usuário.
5. `git commit -m "..."` — nunca `--amend` sem ordem.
