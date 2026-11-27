import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { PairedRepository } from '../repositories/paired.repository';
import { ListService } from './list.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-devices-'));
  dirs.push(dir);
  return dir;
}

const newer = { id: 'd1', name: 'Notebook', paired: '2026-11-26T12:00:00.000Z', seen: null };
const older = { id: 'd2', name: 'Desktop', paired: '2026-11-20T12:00:00.000Z', seen: null };

describe('ListService', () => {
  test('[LIST2-BUS-U01] lists the paired devices from the oldest to the newest', () => {
    const devices = new PairedRepository(new FsAdapter(tempDir()), new MemoryMock());
    devices.save(newer);
    devices.save(older);
    expect(new ListService(devices).execute()).toStrictEqual({
      ok: true,
      value: { devices: [older, newer] },
    });
  });

  test('[LIST2-BUS-U02] passes on a failure to read the devices', () => {
    const broken = { code: 'io', message: 'disco cheio' };
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'devices.json': broken });
    expect(
      new ListService(new PairedRepository(documents, new MemoryMock())).execute(),
    ).toStrictEqual({ ok: false, error: broken });
  });
});
