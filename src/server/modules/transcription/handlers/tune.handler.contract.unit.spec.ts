import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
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

/** O handler numa pasta privada vazia, numa máquina de 2 núcleos. */
function handler(): TuneHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return new TuneHandler(new TuneService(new TuningRepository(new FsAdapter(dir), machineWith(2))));
}

describe('TuneHandler (contract)', () => {
  test('[TUNE-CTR-U01] the answer is the one the contract says', async () => {
    const dictation = { chunk: 5000, threads: 2, noiseSuppression: true };
    const answer = await dispatch(handler(), { dictation });
    expect([
      answer,
      transcriptionContract.tune.output.safeParse(answer.ok && answer.value).success,
    ]).toStrictEqual([
      ok({ dictation, defaults: { chunk: 1000, threads: 1, noiseSuppression: true }, cores: 2 }),
      true,
    ]);
  });
});
