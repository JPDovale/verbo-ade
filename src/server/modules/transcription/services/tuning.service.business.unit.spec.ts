import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { TuningRepository } from '../repositories/tuning.repository';
import { TuningService } from './tuning.service';
import { FixedMock } from '../../../shared/providers/meter/mocks/fixed.mock';

/** Uma máquina com tantos núcleos (e 1 GB de memória). */
function machineWith(cores: number): FixedMock {
  return new FixedMock({}, { cores, memory: 1024 ** 3 });
}

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-transcription-tuning-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('TuningService', () => {
  test('[TUNI2-BUS-U01] gives the saved tuning, the defaults and the cores of the machine', () => {
    const dir = folder();
    writeFileSync(join(dir, 'dictation.yaml'), 'version: 1\nthreads: 12\n');
    expect(
      new TuningService(new TuningRepository(new FsAdapter(dir), machineWith(16))).execute(),
    ).toStrictEqual({
      ok: true,
      value: {
        dictation: { chunk: 1000, threads: 12, noiseSuppression: true },
        defaults: { chunk: 1000, threads: 8, noiseSuppression: true },
        cores: 16,
      },
    });
  });

  test('[TUNI2-BUS-U02] a read that fails comes back as the error', () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const tuning = new TuningRepository(
      new FaultyMock(new FsAdapter(folder()), { 'dictation.yaml': error }),
      machineWith(8),
    );
    expect(new TuningService(tuning).execute()).toStrictEqual({ ok: false, error });
  });
});
