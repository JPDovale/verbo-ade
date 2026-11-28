import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecipesRepository } from '../repositories/recipes.repository';
import { SaveService } from './save.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-save-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function project(): string {
  const dir = folder();
  mkdirSync(join(dir, '.verbo'));
  return dir;
}

const save = (): SaveService => new SaveService(new RecipesRepository(new FsAdapter('/')));

describe('SaveService', () => {
  test('[SAVE0-BUS-U01] a valid recipe is saved and comes back as written on the disk', () => {
    const dir = project();
    expect(
      save().execute(dir, '# nosso\nversion: 1\nrun: pnpm dev\nports:\n  - env: PORT'),
    ).toStrictEqual({
      ok: true,
      value: '# nosso\nversion: 1\nrun: pnpm dev\nports:\n  - env: PORT\n',
    });
    expect(readFileSync(join(dir, '.verbo/sandbox.yaml'), 'utf8')).toBe(
      '# nosso\nversion: 1\nrun: pnpm dev\nports:\n  - env: PORT\n',
    );
  });

  test('[SAVE0-BUS-U02] an invalid recipe is refused and the saved one stays', () => {
    const dir = project();
    writeFileSync(
      join(dir, '.verbo/sandbox.yaml'),
      'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n',
    );
    expect(save().execute(dir, 'version: 1\nrun: ""\nports:\n  - env: PORT\n')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-recipe',
        message: '.verbo/sandbox.yaml: run: Too small: expected string to have >=1 characters',
      },
    });
    expect(readFileSync(join(dir, '.verbo/sandbox.yaml'), 'utf8')).toBe(
      'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n',
    );
  });

  test('[SAVE0-BUS-U03] an invalid first recipe leaves the project without one', () => {
    const dir = project();
    expect(
      save().execute(dir, 'version: 1\nrun: pnpm dev\nports:\n  - env: 1PORT\n'),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-recipe',
        message: '.verbo/sandbox.yaml: ports.0.env: Use um nome de variável: letras, dígitos e _.',
      },
    });
    expect(existsSync(join(dir, '.verbo/sandbox.yaml'))).toBe(false);
  });
});
