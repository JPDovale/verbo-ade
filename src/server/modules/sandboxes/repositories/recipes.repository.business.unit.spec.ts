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
});
