import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LimitsRepository } from '../repositories/limits.repository';
import { LimitsService } from '../services/limits.service';
import { LimitsHandler } from './limits.handler';

const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('LimitsHandler (validation)', () => {
  test('[MCLMS-VAL-U01] refuses an input with fields the contract does not know', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'verbo-machine-limits-validation-'));
    roots.push(dir);
    const handler = new LimitsHandler(new LimitsService(new LimitsRepository(new FsAdapter(dir))));
    expect(await dispatch(handler, { tests: 2 })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "tests"' },
    });
  });
});
