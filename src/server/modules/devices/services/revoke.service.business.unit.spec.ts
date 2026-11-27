import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { PairedRepository } from '../repositories/paired.repository';
import { RevokeService } from './revoke.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-revoke-'));
  dirs.push(dir);
  return dir;
}

describe('RevokeService', () => {
  test('[REVO0-BUS-U01] takes the device off the list and its token off the vault', () => {
    const secrets = new MemoryMock({ 'device-d1': 'tok' });
    const devices = new PairedRepository(new FsAdapter(tempDir()), secrets);
    devices.save({ id: 'd1', name: 'Notebook', paired: '2026-11-26T12:00:00.000Z', seen: null });
    expect(new RevokeService(devices).execute('d1')).toStrictEqual({
      ok: true,
      value: { id: 'd1' },
    });
    expect(devices.all()).toStrictEqual({ ok: true, value: [] });
    expect(secrets.read('device-d1')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "device-d1".' },
    });
  });

  test('[REVO0-BUS-U02] a device that is not paired is not-found', () => {
    const devices = new PairedRepository(new FsAdapter(tempDir()), new MemoryMock());
    expect(new RevokeService(devices).execute('d9')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhuma máquina pareada com o id "d9".' },
    });
  });
});
