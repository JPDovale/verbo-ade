import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { CodesRepository } from '../repositories/codes.repository';
import { CodeService } from '../services/code.service';
import { PairHandler } from './pair.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-devices-handler-'));
  dirs.push(dir);
  return dir;
}

describe('PairHandler', () => {
  test('[PAIR-BUS-U01] answers a new pairing code through the service, and keeps it', async () => {
    const codes = new CodesRepository(new FsAdapter(tempDir()));
    const clock = new ScriptedMock('2026-11-26T12:00:00.000Z', ['a1b2c3d4']);
    expect(await new PairHandler(new CodeService(codes, clock)).handle({})).toStrictEqual({
      ok: true,
      value: { code: 'A1B2-C3D4', minutes: 10 },
    });
    expect(codes.all()).toStrictEqual({
      ok: true,
      value: [{ code: 'A1B2-C3D4', until: 1_795_695_000_000 }],
    });
  });
});
