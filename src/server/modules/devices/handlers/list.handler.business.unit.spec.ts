import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

describe('ListHandler', () => {
  test('[LIST1-BUS-U01] answers the paired devices through the service', async () => {
    expect(await handler().handle({})).toStrictEqual({ ok: true, value: { devices: [device] } });
  });
});
