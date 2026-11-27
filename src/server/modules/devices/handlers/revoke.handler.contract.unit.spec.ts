import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { devicesContract } from '../../../../shared/contracts/devices.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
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

describe('RevokeHandler (contract)', () => {
  test('[REVOKE-CTR-U01] serves the revoke operation of the devices contract', () => {
    expect(setup().handler.contract).toBe(devicesContract.revoke);
  });

  test('[REVOKE-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    expect(await dispatch(setup().handler, { id: 'd1' })).toStrictEqual({
      ok: true,
      value: { id: 'd1' },
    });
  });
});
