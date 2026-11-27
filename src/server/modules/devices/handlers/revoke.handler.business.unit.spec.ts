import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { PairedRepository } from '../repositories/paired.repository';
import { RevokeService } from '../services/revoke.service';
import { RevokeHandler } from './revoke.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-devices-handler-'));
  dirs.push(dir);
  return dir;
}

/** Um handler sobre uma pasta com a máquina `d1` pareada. */
function setup(): { devices: PairedRepository; handler: RevokeHandler } {
  const devices = new PairedRepository(
    new FsAdapter(tempDir()),
    new MemoryMock({ 'device-d1': 'tok' }),
  );
  devices.save({ id: 'd1', name: 'Notebook', paired: '2026-11-26T12:00:00.000Z', seen: null });
  return { devices, handler: new RevokeHandler(new RevokeService(devices)) };
}

describe('RevokeHandler', () => {
  test('[REVOKE-BUS-U01] revokes the device of the id through the service', async () => {
    const { devices, handler } = setup();
    expect(await handler.handle({ id: 'd1' })).toStrictEqual({ ok: true, value: { id: 'd1' } });
    expect(devices.all()).toStrictEqual({ ok: true, value: [] });
  });

  test('[REVOKE-BUS-U02] a device that is not paired is not-found', async () => {
    expect(await setup().handler.handle({ id: 'd9' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Nenhuma máquina pareada com o id "d9".' },
    });
  });
});
