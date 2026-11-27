import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { BindingsRepository } from '../../connections/repositories/bindings.repository';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';

const roots: string[] = [];

function root(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-remove-validation-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function handler(dir: string): RemoveHandler {
  return new RemoveHandler(
    new RemoveService(
      new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/')),
      new BindingsRepository(new FsAdapter(root())),
    ),
  );
}

describe('RemoveHandler (validation)', () => {
  test('[AGREMH-VAL-U01] refuses an input without the slug', async () => {
    expect(await dispatch(handler(root()), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'slug: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[AGREMH-VAL-U02] refuses a slug that is not kebab-case, and removes nothing', async () => {
    const dir = root();
    mkdirSync(join(dir, 'agents'));
    writeFileSync(join(dir, 'agents/Writer.md'), '');
    expect(await dispatch(handler(dir), { slug: 'Writer' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'slug: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
    expect(existsSync(join(dir, 'agents/Writer.md'))).toBe(true);
  });

  test('[AGREMH-VAL-U03] refuses a slug that is not a string', async () => {
    expect(await dispatch(handler(root()), { slug: null })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'slug: Invalid input: expected string, received null',
      },
    });
  });

  test('[AGREMH-VAL-U04] refuses fields the contract does not know', async () => {
    expect(await dispatch(handler(root()), { slug: 'writer', force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
  });
});
