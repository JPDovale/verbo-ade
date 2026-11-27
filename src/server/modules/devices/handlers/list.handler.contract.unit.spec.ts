import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { devicesContract } from '../../../../shared/contracts/devices.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { PairedRepository } from '../repositories/paired.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-devices-handler-'));
  dirs.push(dir);
  return dir;
}

const device = { id: 'd1', name: 'Notebook', paired: '2026-11-26T12:00:00.000Z', seen: null };

function handler(): ListHandler {
  const devices = new PairedRepository(new FsAdapter(tempDir()), new MemoryMock());
  devices.save(device);
  return new ListHandler(new ListService(devices));
}

describe('ListHandler (contract)', () => {
  test('[LIST1-CTR-U01] serves the list operation of the devices contract', () => {
    expect(handler().contract).toBe(devicesContract.list);
  });

  test('[LIST1-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: true,
      value: { devices: [device] },
    });
  });
});
