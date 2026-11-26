import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RegistryRepository } from '../repositories/registry.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'imago-handler-'));
  dirs.push(dir);
  return dir;
}

describe('ListHandler', () => {
  test('[CNLISH-BUS-U01] answers the accounts the service lists', async () => {
    const registry = new RegistryRepository(new FsAdapter(tempDir()));
    registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
    const handler = new ListHandler(new ListService(registry));
    expect(await handler.handle({})).toStrictEqual({
      ok: true,
      value: {
        connections: [
          { id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' },
        ],
      },
    });
  });

  test('[CNLISH-BUS-U02] a failure of the service is the answer', async () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'connections.yaml'), 'version: 2\nconnections: []\n');
    const handler = new ListHandler(new ListService(new RegistryRepository(new FsAdapter(dir))));
    expect(await handler.handle({})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-connections',
        message: 'connections.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
