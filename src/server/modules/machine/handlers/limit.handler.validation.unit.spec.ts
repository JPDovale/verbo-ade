import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LimitsRepository } from '../repositories/limits.repository';
import { LimitService } from '../services/limit.service';
import { LimitHandler } from './limit.handler';

const roots: string[] = [];

/** O handler numa pasta privada vazia, e o que ficou gravado nela. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-machine-limit-validation-'));
  roots.push(dir);
  const limits = new LimitsRepository(new FsAdapter(dir));
  return { limits, handler: new LimitHandler(new LimitService(limits, new RecordedMock())) };
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const NONE = { ok: true, value: { tests: null, sandboxes: null, commands: null, background: 8 } };

describe('LimitHandler (validation)', () => {
  test('[MCLMT-VAL-U01] refuses a limit of zero, and nothing is saved', async () => {
    const { limits, handler } = world();
    expect(await dispatch(handler, { tests: 0, sandboxes: null, commands: null })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'tests: Too small: expected number to be >=1' },
    });
    expect(limits.read()).toStrictEqual(NONE);
  });

  test('[MCLMT-VAL-U02] refuses 21 tests or sandboxes at once', async () => {
    const { handler } = world();
    expect(await dispatch(handler, { tests: 21, sandboxes: null, commands: null })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'tests: Too big: expected number to be <=20' },
    });
    expect(await dispatch(handler, { tests: null, sandboxes: 21, commands: null })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'sandboxes: Too big: expected number to be <=20' },
    });
  });

  test('[MCLMT-VAL-U03] refuses 65 commands at once, and takes 64', async () => {
    const { handler } = world();
    expect(await dispatch(handler, { tests: null, sandboxes: null, commands: 65 })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: 'commands: Too big: expected number to be <=64' },
    });
    expect(await dispatch(handler, { tests: null, sandboxes: null, commands: 64 })).toStrictEqual({
      ok: true,
      value: { tests: null, sandboxes: null, commands: 64, background: 8 },
    });
  });

  test('[MCLMT-VAL-U04] refuses a limit that is not a whole number', async () => {
    const { handler } = world();
    expect(await dispatch(handler, { tests: null, sandboxes: 1.5, commands: null })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'sandboxes: Invalid input: expected int, received number',
      },
    });
  });

  test('[MCLMT-VAL-U05] refuses a key the contract does not know, and a missing one', async () => {
    const { handler } = world();
    expect(
      await dispatch(handler, { tests: null, sandboxes: null, commands: null, cpu: 50 }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "cpu"' },
    });
    expect(await dispatch(handler, { tests: 1, sandboxes: null })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'commands: Invalid input: expected number, received undefined',
      },
    });
  });

  test('[MCLMT-VAL-U06] refuses a background limit out of 1 to 32 (there is no unlimited), and takes 32', async () => {
    const { handler } = world();
    const base = { tests: null, sandboxes: null, commands: null };
    expect([
      await dispatch(handler, { ...base, background: 33 }),
      await dispatch(handler, { ...base, background: null }),
      await dispatch(handler, { ...base, background: 32 }),
    ]).toStrictEqual([
      {
        ok: false,
        error: {
          code: 'invalid-input',
          message: 'background: Too big: expected number to be <=32',
        },
      },
      {
        ok: false,
        error: {
          code: 'invalid-input',
          message: 'background: Invalid input: expected number, received null',
        },
      },
      { ok: true, value: { ...base, background: 32 } },
    ]);
  });
});
