import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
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

/** O handler numa pasta privada vazia, numa máquina de 8 núcleos. */
function handler(): TuningHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  return new TuningHandler(
    new TuningService(new TuningRepository(new FsAdapter(dir), machineWith(8))),
  );
}

describe('TuningHandler (validation)', () => {
  test('[TUNI0-VAL-U01] refuses an input the contract does not take', async () => {
    const refused = await dispatch(handler(), { extra: 1 });
    expect([refused.ok, !refused.ok && refused.error.code]).toStrictEqual([false, 'invalid-input']);
  });
});
