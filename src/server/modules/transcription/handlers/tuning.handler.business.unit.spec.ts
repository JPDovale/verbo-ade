import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

/** O handler numa pasta privada com o `dictation.yaml` dado, numa máquina de 8 núcleos. */
function handlerWith(text: string): TuningHandler {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  writeFileSync(join(dir, 'dictation.yaml'), text);
  return new TuningHandler(
    new TuningService(new TuningRepository(new FsAdapter(dir), machineWith(8))),
  );
}

describe('TuningHandler (business)', () => {
  test('[TUNI0-BUS-U01] gives the saved tuning of the dictation, with the defaults and the cores', async () => {
    const handler = handlerWith('version: 1\nchunk: 3000\nthreads: 1\nnoiseSuppression: false\n');
    expect(await handler.handle({})).toStrictEqual(
      ok({
        dictation: { chunk: 3000, threads: 1, noiseSuppression: false },
        defaults: { chunk: 1000, threads: 4, noiseSuppression: true },
        cores: 8,
      }),
    );
  });
});
