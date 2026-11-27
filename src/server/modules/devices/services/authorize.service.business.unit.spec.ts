import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { PairedRepository } from '../repositories/paired.repository';
import { AuthorizeService } from './authorize.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-authorize-'));
  dirs.push(dir);
  return dir;
}

const broken = { code: 'io', message: 'disco cheio' };
const unauthorized = {
  ok: false,
  error: { code: 'unauthorized', message: 'Esta máquina não está pareada.' },
};

const laptop = {
  id: 'd1',
  name: 'Notebook',
  paired: '2026-11-26T10:00:00.000Z',
  seen: '2026-11-26T11:59:00.000Z',
};

/** Duas máquinas pareadas, cada uma com o seu token no cofre. */
function paired(): PairedRepository {
  const devices = new PairedRepository(
    new FsAdapter(tempDir()),
    new MemoryMock({ 'device-d1': 'tok-1', 'device-d2': 'tok-2' }),
  );
  devices.save(laptop);
  devices.save({ ...laptop, id: 'd2', name: 'Desktop', seen: null });
  return devices;
}

describe('AuthorizeService', () => {
  test('[AUTHOR-BUS-U01] answers the device that owns the token, writing when it was last seen', () => {
    const devices = paired();
    const service = new AuthorizeService(devices, new FixedMock('2026-11-26T12:00:00.000Z'));
    expect(service.execute('tok-1')).toStrictEqual({ ok: true, value: 'd1' });
    expect(devices.all()).toStrictEqual({
      ok: true,
      value: [
        { ...laptop, id: 'd2', name: 'Desktop', seen: null },
        { ...laptop, seen: '2026-11-26T12:00:00.000Z' },
      ],
    });
  });

  test('[AUTHOR-BUS-U02] within a minute of the last time, it is not written again', () => {
    const devices = paired();
    const service = new AuthorizeService(devices, new FixedMock('2026-11-26T11:59:59.999Z'));
    expect(service.execute('tok-1')).toStrictEqual({ ok: true, value: 'd1' });
    expect(devices.all()).toStrictEqual({
      ok: true,
      value: [laptop, { ...laptop, id: 'd2', name: 'Desktop', seen: null }],
    });
  });

  test('[AUTHOR-BUS-U03] a device never seen gets seen now', () => {
    const devices = paired();
    const service = new AuthorizeService(devices, new FixedMock('2026-11-26T12:00:00.000Z'));
    expect(service.execute('tok-2')).toStrictEqual({ ok: true, value: 'd2' });
    expect(devices.all()).toStrictEqual({
      ok: true,
      value: [laptop, { ...laptop, id: 'd2', name: 'Desktop', seen: '2026-11-26T12:00:00.000Z' }],
    });
  });

  test('[AUTHOR-BUS-U04] a token of no device is unauthorized', () => {
    const service = new AuthorizeService(paired(), new FixedMock());
    expect(service.execute('tok-9')).toStrictEqual(unauthorized);
  });

  test('[AUTHOR-BUS-U05] a revoked device loses access on the next call', () => {
    const devices = paired();
    const service = new AuthorizeService(devices, new FixedMock());
    devices.remove('d1');
    expect(service.execute('tok-1')).toStrictEqual(unauthorized);
  });

  test('[AUTHOR-BUS-U06] passes on a failure to read the devices or the clock', () => {
    const documents = new FaultyMock(new FsAdapter(tempDir()), { 'devices.json': broken });
    const unreadable = new PairedRepository(documents, new MemoryMock());
    const stopped = new ScriptedMock('2026-11-26T12:00:00.000Z', [], { now: broken });
    expect(new AuthorizeService(unreadable, new FixedMock()).execute('tok-1')).toStrictEqual({
      ok: false,
      error: broken,
    });
    expect(new AuthorizeService(paired(), stopped).execute('tok-1')).toStrictEqual({
      ok: false,
      error: broken,
    });
  });
});
