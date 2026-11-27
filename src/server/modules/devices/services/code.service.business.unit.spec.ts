import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { CodesRepository } from '../repositories/codes.repository';
import { CodeService } from './code.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-code-'));
  dirs.push(dir);
  return dir;
}

/** `2026-11-26T12:00:00.000Z`, em milissegundos. */
const NOW = 1_795_694_400_000;
const broken = { code: 'io', message: 'disco cheio' };

function clock(): ScriptedMock {
  return new ScriptedMock('2026-11-26T12:00:00.000Z', ['a1b2c3d4']);
}

describe('CodeService', () => {
  test('[CODE-BUS-U01] creates a short code, valid for ten minutes, and keeps it', () => {
    const codes = new CodesRepository(new FsAdapter(tempDir()));
    expect(new CodeService(codes, clock()).execute()).toStrictEqual({
      ok: true,
      value: { code: 'A1B2-C3D4', minutes: 10 },
    });
    expect(codes.all()).toStrictEqual({
      ok: true,
      value: [{ code: 'A1B2-C3D4', until: NOW + 600_000 }],
    });
  });

  test('[CODE-BUS-U02] drops the expired codes and keeps the valid ones', () => {
    const codes = new CodesRepository(new FsAdapter(tempDir()));
    codes.replace([
      { code: 'OLD0-0000', until: NOW },
      { code: 'LIVE-0000', until: NOW + 1 },
    ]);
    new CodeService(codes, clock()).execute();
    expect(codes.all()).toStrictEqual({
      ok: true,
      value: [
        { code: 'LIVE-0000', until: NOW + 1 },
        { code: 'A1B2-C3D4', until: NOW + 600_000 },
      ],
    });
  });

  test('[CODE-BUS-U03] passes on a failure of the clock', () => {
    const codes = new CodesRepository(new FsAdapter(tempDir()));
    const time = new ScriptedMock('2026-11-26T12:00:00.000Z', [], { now: broken });
    const random = new ScriptedMock('2026-11-26T12:00:00.000Z', [], { token: broken });
    expect(new CodeService(codes, time).execute()).toStrictEqual({ ok: false, error: broken });
    expect(new CodeService(codes, random).execute()).toStrictEqual({ ok: false, error: broken });
  });

  test('[CODE-BUS-U04] passes on a failure to read the codes', () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'pairings.json': broken });
    expect(new CodeService(new CodesRepository(documents), clock()).execute()).toStrictEqual({
      ok: false,
      error: broken,
    });
  });
});
