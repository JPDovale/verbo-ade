import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { TuningRepository } from '../repositories/tuning.repository';
import { TuneService } from './tune.service';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';

/** Uma máquina com tantos núcleos (e 1 GB de memória). */
function machineWith(cores: number): FixedMock {
  return new FixedMock({}, { cores, memory: 1024 ** 3 });
}

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-tune-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Os padrões de uma máquina de 4 núcleos. */
const DEFAULTS = { chunk: 1000, threads: 2, noiseSuppression: true };

describe('TuneService', () => {
  test('[TUNE0-BUS-U01] saves the tuning, tells the clients and gives it back', () => {
    const transport = new RecordedMock();
    const tuning = new TuningRepository(new FsAdapter(folder()), machineWith(4), transport);
    const dictation = { chunk: 500, threads: 3, noiseSuppression: false };
    expect([
      new TuneService(tuning).execute(dictation),
      tuning.read(),
      transport.published,
    ]).toStrictEqual([
      { ok: true, value: { dictation, defaults: DEFAULTS, cores: 4 } },
      { ok: true, value: { dictation, defaults: DEFAULTS, cores: 4 } },
      [{ name: 'transcription:changed', data: {} }],
    ]);
  });

  test('[TUNE0-BUS-U02] refuses more threads than the cores of the machine, saving nothing', () => {
    const dir = folder();
    const transport = new RecordedMock();
    const tuning = new TuningRepository(new FsAdapter(dir), machineWith(4), transport);
    expect([
      new TuneService(tuning).execute({ chunk: 1000, threads: 5, noiseSuppression: true }),
      existsSync(join(dir, 'dictation.yaml')),
      transport.published,
    ]).toStrictEqual([
      {
        ok: false,
        error: {
          code: 'too-many-threads',
          message: 'Esta máquina tem 4 núcleo(s): escolha até 4 thread(s).',
        },
      },
      false,
      [],
    ]);
  });

  test('[TUNE0-BUS-U03] takes as many threads as the cores of the machine', () => {
    const tuning = new TuningRepository(new FsAdapter(folder()), machineWith(4));
    const dictation = { chunk: 1000, threads: 4, noiseSuppression: true };
    expect(new TuneService(tuning).execute(dictation)).toStrictEqual({
      ok: true,
      value: { dictation, defaults: DEFAULTS, cores: 4 },
    });
  });

  test('[TUNE0-BUS-U04] a write that fails comes back as the error', () => {
    const error = { code: 'io-failed', message: 'disco cheio' };
    const tuning = new TuningRepository(
      new FaultyMock(new FsAdapter(folder()), { 'dictation.yaml': error }),
      machineWith(4),
    );
    expect(new TuneService(tuning).execute(DEFAULTS)).toStrictEqual({ ok: false, error });
  });
});
