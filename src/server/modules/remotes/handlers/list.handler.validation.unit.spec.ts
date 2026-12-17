import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LinkedRepository } from '../repositories/linked.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('ListHandler (validation)', () => {
  test('[LIST1-VAL-U01] refuses an input with fields the contract does not know', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'verbo-remotes-list-validation-'));
    roots.push(dir);
    const handler = new ListHandler(new ListService(new LinkedRepository(new FsAdapter(dir))));
    expect(await dispatch(handler, { machine: 'local' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "machine"' },
    });
  });
});
