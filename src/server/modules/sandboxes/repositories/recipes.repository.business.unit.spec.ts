import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecipesRepository } from './recipes.repository';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-recipes-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Um projeto com a `.verbo`, ainda sem a receita. */
function project(): string {
  const dir = folder();
  mkdirSync(join(dir, '.verbo'));
  return dir;
}

/** Um projeto com o `.verbo/sandbox.yaml` dado. */
function projectWith(recipe: string): string {
  const dir = project();
  writeFileSync(join(dir, '.verbo/sandbox.yaml'), recipe);
  return dir;
}

const VALID = 'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n';

describe('RecipesRepository', () => {
  test('[RECI1-BUS-U01] a project without the recipe has no text and no recipe', () => {
    const recipes = new RecipesRepository(new FsAdapter('/'));
    const dir = project();
    expect(recipes.text(dir)).toStrictEqual({ ok: true, value: null });
    expect(recipes.read(dir)).toStrictEqual({ ok: true, value: null });
  });

  test('[RECI1-BUS-U02] the recipe is read as written, and validated with the defaults', () => {
    const recipes = new RecipesRepository(new FsAdapter('/'));
    const dir = projectWith(`# do time\n${VALID}`);
    expect(recipes.text(dir)).toStrictEqual({ ok: true, value: `# do time\n${VALID}` });
    expect(recipes.read(dir)).toStrictEqual({
      ok: true,
      value: {
        version: 1,
        setup: [],
        seed: [],
        run: 'pnpm dev',
        ports: [{ env: 'PORT' }],
        env: {},
        copy: [],
        compose: [],
      },
    });
  });

  test('[RECI1-BUS-U03] a recipe out of the schema is refused with the problems', () => {
    const recipes = new RecipesRepository(new FsAdapter('/'));
    const dir = projectWith('version: 1\nrun: pnpm dev\nports: []\n');
    expect(recipes.read(dir)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-recipe',
        message: '.verbo/sandbox.yaml: ports: Too small: expected array to have >=1 items',
      },
    });
  });

  test('[RECI1-BUS-U10] a port says how to know it is up: a path, or tcp; anything else is refused', () => {
    const recipes = new RecipesRepository(new FsAdapter('/'));
    const ports = '  - env: PORT\n    health: /health\n  - env: WEB_PORT\n    health: tcp\n';
    const dir = projectWith(`version: 1\nrun: pnpm dev\nports:\n${ports}`);
    const read = recipes.read(dir);
    expect(read.ok && read.value?.ports).toStrictEqual([
      { env: 'PORT', health: '/health' },
      { env: 'WEB_PORT', health: 'tcp' },
    ]);
    const wrong = projectWith(
      'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n    health: health\n',
    );
    expect(recipes.read(wrong)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-recipe',
        message:
          '.verbo/sandbox.yaml: ports.0.health: Use tcp, ou um caminho HTTP que começa com / (/health).',
      },
    });
  });

  test('[RECI1-BUS-U04] write saves a valid recipe ending in a new line, and returns it', () => {
    const recipes = new RecipesRepository(new FsAdapter('/'));
    const dir = project();
    expect(
      recipes.write(dir, 'version: 1\nrun: npm start\nports:\n  - env: API_PORT'),
    ).toStrictEqual({
      ok: true,
      value: {
        version: 1,
        setup: [],
        seed: [],
        run: 'npm start',
        ports: [{ env: 'API_PORT' }],
        env: {},
        copy: [],
        compose: [],
      },
    });
    expect(readFileSync(join(dir, '.verbo/sandbox.yaml'), 'utf8')).toBe(
      'version: 1\nrun: npm start\nports:\n  - env: API_PORT\n',
    );
  });

  test('[RECI1-BUS-U05] an invalid recipe is refused, and the previous file comes back as it was', () => {
    const recipes = new RecipesRepository(new FsAdapter('/'));
    const dir = projectWith(VALID);
    expect(recipes.write(dir, 'version: 1\nrun: pnpm dev\nports: []\n')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-recipe',
        message: '.verbo/sandbox.yaml: ports: Too small: expected array to have >=1 items',
      },
    });
    expect(readFileSync(join(dir, '.verbo/sandbox.yaml'), 'utf8')).toBe(VALID);
  });

  test('[RECI1-BUS-U06] an invalid recipe where there was none leaves no file behind', () => {
    const recipes = new RecipesRepository(new FsAdapter('/'));
    const dir = project();
    expect(recipes.write(dir, 'version: 1\nrun: pnpm dev\n')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-recipe',
        message: '.verbo/sandbox.yaml: ports: Invalid input: expected array, received undefined',
      },
    });
    expect(existsSync(join(dir, '.verbo/sandbox.yaml'))).toBe(false);
  });

  test('[RECI1-BUS-U07] a recipe that cannot be read passes the error on, and nothing is written', () => {
    const dir = projectWith(VALID);
    const path = `${dir.slice(1)}/.verbo/sandbox.yaml`;
    const error = { code: 'io-failed', message: `${path}: sem permissão` };
    const recipes = new RecipesRepository(new FaultyMock(new FsAdapter('/'), { [path]: error }));
    expect(recipes.text(dir)).toStrictEqual({ ok: false, error });
    expect(recipes.read(dir)).toStrictEqual({ ok: false, error });
    expect(recipes.write(dir, 'version: 2\n')).toStrictEqual({ ok: false, error });
    expect(readFileSync(join(dir, '.verbo/sandbox.yaml'), 'utf8')).toBe(VALID);
  });

  test('[RECI1-BUS-U08] reads the variables of an env file in the project folder, ports still unfilled', () => {
    const dir = project();
    writeFileSync(
      join(dir, '.verbo/tests.env'),
      '# testes\nNODE_ENV=test\nDB=localhost:${DB_PORT}\n',
    );
    const recipes = new RecipesRepository(new FsAdapter('/'));
    expect(recipes.variables(dir, '.verbo/tests.env')).toStrictEqual({
      ok: true,
      value: { NODE_ENV: 'test', DB: 'localhost:${DB_PORT}' },
    });
  });

  test('[RECI1-BUS-U09] an env file that does not exist, or cannot be read, is the error with its name', () => {
    const dir = project();
    writeFileSync(join(dir, '.verbo/tests.env'), 'A=1\n');
    const path = `${dir.slice(1)}/.verbo/tests.env`;
    const error = { code: 'io-failed', message: `${path}: sem permissão` };
    const faulty = new RecipesRepository(new FaultyMock(new FsAdapter('/'), { [path]: error }));
    expect(new RecipesRepository(new FsAdapter('/')).variables(dir, 'tests.env')).toStrictEqual({
      ok: false,
      error: {
        code: 'not-found',
        message: 'tests.env: o arquivo de variáveis dos testes não existe na pasta do projeto.',
      },
    });
    expect(faulty.variables(dir, '.verbo/tests.env')).toStrictEqual({
      ok: false,
      error: { code: 'io-failed', message: `.verbo/tests.env: ${path}: sem permissão` },
    });
  });
});
