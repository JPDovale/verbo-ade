import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RegistryRepository } from '../repositories/registry.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-handler-'));
  dirs.push(dir);
  return dir;
}

function handler(): ListHandler {
  return new ListHandler(new ListService(new RegistryRepository(new FsAdapter(tempDir()))));
}

describe('ListHandler (validation)', () => {
  test('[CNLISH-VAL-U01] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(), { provider: 'codex' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "provider"' },
    });
  });

  test('[CNLISH-VAL-U02] refuses a missing input', async () => {
    expect(await dispatch(handler(), null)).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: '(raiz): Invalid input: expected object, received null',
      },
    });
  });
});
