import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import { recipeStored } from '../../../../shared/schemas/sandbox.schema';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import { ScopeService, type Scope } from './scope.service';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A receita do projeto: a bateria `unit` aceita caminhos (com `paths`), e a `e2e`, não. */
const RECIPE = recipeStored.schema.parse({
  version: 1,
  setup: ['pnpm install'],
  run: 'pnpm dev',
  ports: [{ env: 'PORT' }],
  tests: {
    suites: [
      { id: 'unit', run: 'pnpm test', paths: 'pnpm vitest run $VERBO_PATHS', timeout: 60 },
      { id: 'e2e', run: 'pnpm e2e' },
    ],
  },
});

/** Um projeto com a receita dada (um JSON também é YAML), apagado no fim do caso. */
function project(recipe: string = JSON.stringify(RECIPE)): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-scope-'));
  roots.push(dir);
  mkdirSync(join(dir, '.verbo'));
  writeFileSync(join(dir, '.verbo', 'sandbox.yaml'), recipe);
  return dir;
}

/** O escopo de um pedido com os caminhos dados, sem baterias, no projeto da receita. */
function scope(paths: readonly string[]): Result<Scope, AppError> {
  return new ScopeService(new RecipesRepository(new FsAdapter('/'))).execute(project(), [], paths);
}

/** O escopo aceito com os caminhos dados: só a `unit` roda, e a `e2e` fica de fora. */
function accepted(paths: string[]) {
  return { ok: true, value: { recipe: RECIPE, suites: ['unit'], paths, pathless: ['e2e'] } };
}

/** O fim da mensagem de um caminho recusado. */
const RELATIVE = 'Os caminhos são relativos à raiz da cópia testada.';

describe('ScopeService', () => {
  test('[SCOPE-BUS-U01] a file, a folder with a slash at the end and globs are accepted, the globs as they came', () => {
    expect(
      scope([
        'src/a.spec.ts',
        'src/server/',
        'src/*.spec.ts',
        'src/**/*.spec.ts',
        'src/{a,b}.spec.ts',
        'src/a?.spec.ts',
        'src/[ab].spec.ts',
      ]),
    ).toStrictEqual(
      accepted([
        'src/**/*.spec.ts',
        'src/*.spec.ts',
        'src/[ab].spec.ts',
        'src/a.spec.ts',
        'src/a?.spec.ts',
        'src/server',
        'src/{a,b}.spec.ts',
      ]),
    );
  });

  test('[SCOPE-BUS-U02] the paths are normalized: no ./, no repeated or last slash, / instead of \\, unique and sorted', () => {
    expect(scope(['./a//b/', 'c\\d.ts', 'a/./b', 'z.ts', 'c/d.ts', 'a/b'])).toStrictEqual(
      accepted(['a/b', 'c/d.ts', 'z.ts']),
    );
  });

  test('[SCOPE-BUS-U03] no paths is no limit: every suite runs, none left out', () => {
    expect(scope([])).toStrictEqual({
      ok: true,
      value: { recipe: RECIPE, suites: ['unit', 'e2e'], paths: [], pathless: [] },
    });
  });

  test('[SCOPE-BUS-U04] an empty path, or one with a line break or a NUL, is refused', () => {
    expect(scope(['a.ts', ''])).toStrictEqual({
      ok: false,
      error: { code: 'invalid-paths', message: `Caminho recusado: "" está vazio. ${RELATIVE}` },
    });
    expect(scope(['  '])).toStrictEqual({
      ok: false,
      error: { code: 'invalid-paths', message: `Caminho recusado: "  " está vazio. ${RELATIVE}` },
    });
    expect(scope(['a.ts\nb.ts'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "a.ts\\nb.ts" tem quebra de linha ou NUL. ${RELATIVE}`,
      },
    });
    expect(scope(['a.ts\rb.ts'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "a.ts\\rb.ts" tem quebra de linha ou NUL. ${RELATIVE}`,
      },
    });
    expect(scope(['a\0.ts'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "a\\u0000.ts" tem quebra de linha ou NUL. ${RELATIVE}`,
      },
    });
  });

  test('[SCOPE-BUS-U05] an absolute path is refused, also a drive or a share of Windows', () => {
    const absolute = 'é absoluto; diga-o a partir da raiz da cópia testada';
    expect(scope(['/abs'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "/abs" ${absolute}. ${RELATIVE}`,
      },
    });
    expect(scope(['C:\\x'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "C:\\\\x" ${absolute}. ${RELATIVE}`,
      },
    });
    expect(scope(['C:/x'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "C:/x" ${absolute}. ${RELATIVE}`,
      },
    });
    expect(scope(['\\\\srv\\x'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "\\\\\\\\srv\\\\x" ${absolute}. ${RELATIVE}`,
      },
    });
  });

  test('[SCOPE-BUS-U06] a path that leaves the copy with .., or that is the root, is refused', () => {
    expect(scope(['a/../../b'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "a/../../b" sai da cópia (tem um segmento ..). ${RELATIVE}`,
      },
    });
    expect(scope(['..'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: ".." sai da cópia (tem um segmento ..). ${RELATIVE}`,
      },
    });
    expect(scope(['.'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "." é a raiz da cópia; para o repositório inteiro, não passe caminhos. ${RELATIVE}`,
      },
    });
    expect(scope(['./'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "./" é a raiz da cópia; para o repositório inteiro, não passe caminhos. ${RELATIVE}`,
      },
    });
  });

  test('[SCOPE-BUS-U07] up to 100 paths are accepted; more are refused', () => {
    const hundred = Array.from(
      { length: 100 },
      (_, at) => `spec-${String(at).padStart(3, '0')}.ts`,
    );
    expect(scope(hundred)).toStrictEqual(accepted(hundred));
    expect(scope([...hundred, 'spec-100.ts'])).toStrictEqual({
      ok: false,
      error: { code: 'invalid-paths', message: 'Caminhos demais: 101 (até 100 por pedido).' },
    });
  });

  test('[SCOPE-BUS-U08] a project without tests, or suites it does not have, is refused before the paths', () => {
    const service = new ScopeService(new RecipesRepository(new FsAdapter('/')));
    const untested = project('version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n');
    expect(service.execute(untested, [], ['/abs'])).toStrictEqual({
      ok: false,
      error: {
        code: 'no-tests',
        message:
          'O projeto ainda não diz quais são os testes: escreva `tests` em .verbo/sandbox.yaml.',
      },
    });
    expect(service.execute(project(), ['lint'], ['/abs'])).toStrictEqual({
      ok: false,
      error: {
        code: 'unknown-suite',
        message: 'Baterias que o projeto não tem: lint. As que tem: unit, e2e.',
      },
    });
  });

  test('[SCOPE-BUS-U09] asked suites run as asked; with paths, only if all of them accept paths', () => {
    const service = new ScopeService(new RecipesRepository(new FsAdapter('/')));
    expect(service.execute(project(), ['e2e'], [])).toStrictEqual({
      ok: true,
      value: { recipe: RECIPE, suites: ['e2e'], paths: [], pathless: [] },
    });
    expect(service.execute(project(), ['unit'], ['src/a/'])).toStrictEqual({
      ok: true,
      value: { recipe: RECIPE, suites: ['unit'], paths: ['src/a'], pathless: [] },
    });
    expect(service.execute(project(), ['unit', 'e2e'], ['src/a'])).toStrictEqual({
      ok: false,
      error: {
        code: 'paths-unsupported',
        message:
          'Baterias que não aceitam caminhos (sem `paths` na receita): e2e. As que aceitam: unit.',
      },
    });
  });

  test('[SCOPE-BUS-U10] a path that starts with -, which the tool would read as an option, is refused; a - further on is not', () => {
    const option = 'começa com -, e a ferramenta o leria como uma opção';
    expect(scope(['--plugin=x.js'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "--plugin=x.js" ${option}. ${RELATIVE}`,
      },
    });
    expect(scope(['./-x/a.spec.ts'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-paths',
        message: `Caminho recusado: "./-x/a.spec.ts" ${option}. ${RELATIVE}`,
      },
    });
    expect(scope(['src/-x/a-b.spec.ts'])).toStrictEqual(accepted(['src/-x/a-b.spec.ts']));
  });
});
