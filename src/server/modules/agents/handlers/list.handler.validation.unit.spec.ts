import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { DefinitionsRepository } from '../repositories/definitions.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const roots: string[] = [];

function handler(): ListHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-agents-list-validation-'));
  roots.push(dir);
  return new ListHandler(
    new ListService(new DefinitionsRepository(new FsAdapter(dir), new FsAdapter('/'))),
  );
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('ListHandler (validation)', () => {
  test('[AGLISH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(), { folder: 'agents' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "folder"' },
    });
  });

  test('[AGLISH-VAL-U02] refuses an input that is a number', async () => {
    expect(await dispatch(handler(), 42)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received number',
      },
    });
  });

  test('[AGLISH-VAL-U03] refuses an input that is not an object', async () => {
    expect(await dispatch(handler(), ['agents'])).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received array',
      },
    });
  });
});
