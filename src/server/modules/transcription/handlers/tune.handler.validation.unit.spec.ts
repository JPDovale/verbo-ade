import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { fail } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TuningRepository } from '../repositories/tuning.repository';
import { TuneService } from '../services/tune.service';
import { TuneHandler } from './tune.handler';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';

/** Uma máquina com tantos núcleos (e 1 GB de memória). */
function machineWith(cores: number): FixedMock {
  return new FixedMock({}, { cores, memory: 1024 ** 3 });
}

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** O handler numa pasta privada vazia, numa máquina de 8 núcleos. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const handler = new TuneHandler(
    new TuneService(new TuningRepository(new FsAdapter(dir), machineWith(8))),
  );
  return { dir, handler };
}

const DEFAULTS = { chunk: 1000, threads: 4, noiseSuppression: true };

describe('TuneHandler (validation)', () => {
  test('[TUNE-VAL-U01] refuses a chunk shorter than half a second or longer than five, saving nothing', async () => {
    const { dir, handler } = world();
    expect([
      await dispatch(handler, { dictation: { ...DEFAULTS, chunk: 499 } }),
      await dispatch(handler, { dictation: { ...DEFAULTS, chunk: 5001 } }),
      existsSync(join(dir, 'dictation.yaml')),
    ]).toStrictEqual([
      fail({
        code: 'invalid-input',
        message: 'dictation.chunk: Too small: expected number to be >=500',
      }),
      fail({
        code: 'invalid-input',
        message: 'dictation.chunk: Too big: expected number to be <=5000',
      }),
      false,
    ]);
  });

  test('[TUNE-VAL-U02] refuses zero threads', async () => {
    const { handler } = world();
    expect(await dispatch(handler, { dictation: { ...DEFAULTS, threads: 0 } })).toStrictEqual(
      fail({
        code: 'invalid-input',
        message: 'dictation.threads: Too small: expected number to be >=1',
      }),
    );
  });

  test('[TUNE-VAL-U03] refuses a tuning without the noise suppression', async () => {
    const { handler } = world();
    expect(await dispatch(handler, { dictation: { chunk: 1000, threads: 4 } })).toStrictEqual(
      fail({
        code: 'invalid-input',
        message: 'dictation.noiseSuppression: Invalid input: expected boolean, received undefined',
      }),
    );
  });

  test('[TUNE-VAL-U04] refuses a key the contract does not know', async () => {
    const { handler } = world();
    expect(
      await dispatch(handler, { dictation: { ...DEFAULTS, echoCancellation: false } }),
    ).toStrictEqual(
      fail({ code: 'invalid-input', message: 'dictation: Unrecognized key: "echoCancellation"' }),
    );
  });
});
