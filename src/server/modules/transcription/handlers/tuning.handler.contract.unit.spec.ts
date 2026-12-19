import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { transcriptionContract } from '../../../../shared/contracts/transcription.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { TuningRepository } from '../repositories/tuning.repository';
import { TuningService } from '../services/tuning.service';
import { TuningHandler } from './tuning.handler';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';

/** Uma máquina com tantos núcleos (e 1 GB de memória). */
function machineWith(cores: number): FixedMock {
  return new FixedMock({}, { cores, memory: 1024 ** 3 });
}

const roots: string[] = [];

afterEach(() => roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** O handler numa pasta privada vazia, numa máquina de 28 núcleos. */
function handler(): TuningHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return new TuningHandler(
    new TuningService(new TuningRepository(new FsAdapter(dir), machineWith(28))),
  );
}

/** Os padrões de uma máquina de 28 núcleos: 8 threads. */
const DEFAULTS = { chunk: 1000, threads: 8, noiseSuppression: true };

describe('TuningHandler (contract)', () => {
  test('[TUNI0-CTR-U01] the answer is the one the contract says', async () => {
    const answer = await dispatch(handler(), {});
    expect([
      answer,
      transcriptionContract.tuning.output.safeParse(answer.ok && answer.value).success,
    ]).toStrictEqual([ok({ dictation: DEFAULTS, defaults: DEFAULTS, cores: 28 }), true]);
  });
});
