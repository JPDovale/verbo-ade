import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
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

/** O handler numa pasta privada vazia, numa máquina de 8 núcleos, e o que ele avisa. */
function world() {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-'));
  roots.push(dir);
  const transport = new RecordedMock();
  const tuning = new TuningRepository(new FsAdapter(dir), machineWith(8), transport);
  return { dir, transport, handler: new TuneHandler(new TuneService(tuning)) };
}

const DEFAULTS = { chunk: 1000, threads: 4, noiseSuppression: true };

describe('TuneHandler (business)', () => {
  test('[TUNE-BUS-U01] saves the tuning of the dictation, tells the clients and gives it back', async () => {
    const { dir, transport, handler } = world();
    const dictation = { chunk: 1500, threads: 8, noiseSuppression: false };
    expect([
      await handler.handle({ dictation }),
      readFileSync(join(dir, 'dictation.yaml'), 'utf8'),
      transport.published,
    ]).toStrictEqual([
      ok({ dictation, defaults: DEFAULTS, cores: 8 }),
      'version: 1\nchunk: 1500\nthreads: 8\nnoiseSuppression: false\n',
      [{ name: 'transcription:changed', data: {} }],
    ]);
  });

  test('[TUNE-BUS-U02] refuses more threads than the cores of the machine', async () => {
    const { transport, handler } = world();
    expect([
      await handler.handle({ dictation: { ...DEFAULTS, threads: 9 } }),
      transport.published,
    ]).toStrictEqual([
      fail({
        code: 'too-many-threads',
        message: 'Esta máquina tem 8 núcleo(s): escolha até 8 thread(s).',
      }),
      [],
    ]);
  });
});
