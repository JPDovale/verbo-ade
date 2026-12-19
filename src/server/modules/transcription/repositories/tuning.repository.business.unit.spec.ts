import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { TuningRepository } from './tuning.repository';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';

/** Uma máquina com tantos núcleos (e 1 GB de memória). */
function machineWith(cores: number): FixedMock {
  return new FixedMock({}, { cores, memory: 1024 ** 3 });
}

const roots: string[] = [];

/** Uma pasta privada vazia. */
function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-tuning-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** A pasta privada com o `dictation.yaml` dado. */
function written(text: string): string {
  const dir = folder();
  writeFileSync(join(dir, 'dictation.yaml'), text);
  return dir;
}

/** Os padrões de uma máquina de 8 núcleos: pedaços de 1 s, 4 threads e o ruído tirado. */
const EIGHT = { chunk: 1000, threads: 4, noiseSuppression: true };

describe('TuningRepository', () => {
  test('[TUNI1-BUS-U01] without the file, everything is the default: half of the cores, from 1 up to 8', () => {
    const dir = folder();
    expect([
      new TuningRepository(new FsAdapter(dir), machineWith(28)).read(),
      new TuningRepository(new FsAdapter(dir), machineWith(8)).read(),
      new TuningRepository(new FsAdapter(dir), machineWith(1)).read(),
    ]).toStrictEqual([
      {
        ok: true,
        value: {
          dictation: { ...EIGHT, threads: 8 },
          defaults: { ...EIGHT, threads: 8 },
          cores: 28,
        },
      },
      { ok: true, value: { dictation: EIGHT, defaults: EIGHT, cores: 8 } },
      {
        ok: true,
        value: {
          dictation: { ...EIGHT, threads: 1 },
          defaults: { ...EIGHT, threads: 1 },
          cores: 1,
        },
      },
    ]);
  });

  test('[TUNI1-BUS-U02] reads what was saved, and a missing key is its default', () => {
    const tuning = new TuningRepository(
      new FsAdapter(written('version: 1\nchunk: 500\nnoiseSuppression: false\n')),
      machineWith(8),
    );
    expect(tuning.read()).toStrictEqual({
      ok: true,
      value: {
        dictation: { chunk: 500, threads: 4, noiseSuppression: false },
        defaults: EIGHT,
        cores: 8,
      },
    });
  });

  test('[TUNI1-BUS-U03] threads saved above the cores of the machine are the cores', () => {
    const tuning = new TuningRepository(
      new FsAdapter(written('version: 1\nthreads: 16\n')),
      machineWith(6),
    );
    expect([tuning.read(), tuning.threads()]).toStrictEqual([
      {
        ok: true,
        value: {
          dictation: { chunk: 1000, threads: 6, noiseSuppression: true },
          defaults: { chunk: 1000, threads: 3, noiseSuppression: true },
          cores: 6,
        },
      },
      6,
    ]);
  });

  test('[TUNI1-BUS-U04] a file out of range or that is not YAML counts as the defaults', () => {
    expect([
      new TuningRepository(
        new FsAdapter(written('version: 1\nchunk: 499\nthreads: 2\n')),
        machineWith(8),
      ).read(),
      new TuningRepository(new FsAdapter(written('chunk: [500\n')), machineWith(8)).read(),
    ]).toStrictEqual([
      { ok: true, value: { dictation: EIGHT, defaults: EIGHT, cores: 8 } },
      { ok: true, value: { dictation: EIGHT, defaults: EIGHT, cores: 8 } },
    ]);
  });

  test('[TUNI1-BUS-U05] a read the documents refuse comes back as the error, and the threads are the default', () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const tuning = new TuningRepository(
      new FaultyMock(new FsAdapter(written('version: 1\nthreads: 2\n')), {
        'dictation.yaml': error,
      }),
      machineWith(8),
    );
    expect([tuning.read(), tuning.threads()]).toStrictEqual([{ ok: false, error }, 4]);
  });

  test('[TUNI1-BUS-U06] the threads are the ones saved, read again at each call', () => {
    const dir = folder();
    const tuning = new TuningRepository(new FsAdapter(dir), machineWith(8));
    const before = tuning.threads();
    writeFileSync(join(dir, 'dictation.yaml'), 'version: 1\nthreads: 2\n');
    expect([before, tuning.threads()]).toStrictEqual([4, 2]);
  });

  test('[TUNI1-BUS-U07] writes the whole file with the version, tells the clients and reads it back', () => {
    const dir = folder();
    const transport = new RecordedMock();
    const tuning = new TuningRepository(new FsAdapter(dir), machineWith(8), transport);
    const dictation = { chunk: 2000, threads: 6, noiseSuppression: false };
    expect(tuning.write(dictation)).toStrictEqual({
      ok: true,
      value: { dictation, defaults: EIGHT, cores: 8 },
    });
    expect([
      readFileSync(join(dir, 'dictation.yaml'), 'utf8'),
      transport.published,
      tuning.read(),
    ]).toStrictEqual([
      'version: 1\nchunk: 2000\nthreads: 6\nnoiseSuppression: false\n',
      [{ name: 'transcription:changed', data: {} }],
      { ok: true, value: { dictation, defaults: EIGHT, cores: 8 } },
    ]);
  });

  test('[TUNI1-BUS-U08] a write the documents refuse comes back as the error, and nobody is told', () => {
    const error = { code: 'io-failed', message: 'disco cheio' };
    const transport = new RecordedMock();
    const tuning = new TuningRepository(
      new FaultyMock(new FsAdapter(folder()), { 'dictation.yaml': error }),
      machineWith(8),
      transport,
    );
    expect([tuning.write(EIGHT), transport.published]).toStrictEqual([{ ok: false, error }, []]);
  });
});
