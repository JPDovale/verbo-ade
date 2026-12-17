import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { LimitsRepository } from '../repositories/limits.repository';
import { LimitsService } from './limits.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-machine-limits-service-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('LimitsService', () => {
  test('[MCLMSS-BUS-U01] without the file, the machine has no limit', () => {
    expect(
      new LimitsService(new LimitsRepository(new FsAdapter(folder()))).execute(),
    ).toStrictEqual({
      ok: true,
      value: { tests: null, sandboxes: null, commands: null, background: 8 },
    });
  });

  test('[MCLMSS-BUS-U02] the limits saved in the private folder', () => {
    const dir = folder();
    writeFileSync(join(dir, 'machine.yaml'), 'version: 1\nlimits:\n  sandboxes: 4\n');
    expect(new LimitsService(new LimitsRepository(new FsAdapter(dir))).execute()).toStrictEqual({
      ok: true,
      value: { tests: null, sandboxes: 4, commands: null, background: 8 },
    });
  });

  test('[MCLMSS-BUS-U03] a file that cannot be read comes back as the error', () => {
    const error = { code: 'io-failed', message: 'sem permissão' };
    const limits = new LimitsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'machine.yaml': error }),
    );
    expect(new LimitsService(limits).execute()).toStrictEqual({ ok: false, error });
  });
});
