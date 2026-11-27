import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { GetService } from '../services/get.service';
import { GetHandler } from './get.handler';

const roots: string[] = [];

function handler(): GetHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-get-validation-'));
  roots.push(dir);
  return new GetHandler(
    new GetService(new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'))),
  );
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('GetHandler (validation)', () => {
  test('[AGGETH-VAL-U01] refuses an input without the slug', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'slug: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[AGGETH-VAL-U02] refuses a slug that is not kebab-case', async () => {
    expect(await dispatch(handler(), { slug: '../Writer' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'slug: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[AGGETH-VAL-U03] refuses a slug that is not a string', async () => {
    expect(await dispatch(handler(), { slug: 7 })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'slug: Invalid input: expected string, received number',
      },
    });
  });

  test('[AGGETH-VAL-U04] refuses fields the contract does not know', async () => {
    expect(await dispatch(handler(), { slug: 'writer', raw: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "raw"' },
    });
  });
});
