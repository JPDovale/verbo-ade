import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RegistryRepository } from '../repositories/registry.repository';
import { ListService } from './list.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-list-'));
  dirs.push(dir);
  return dir;
}

describe('ListService', () => {
  test('[CNLISS-BUS-U01] a machine without accounts lists none', () => {
    const service = new ListService(new RegistryRepository(new FsAdapter(tempDir())));
    expect(service.execute()).toStrictEqual({ ok: true, value: { connections: [] } });
  });

  test('[CNLISS-BUS-U02] lists the registered accounts in order', () => {
    const registry = new RegistryRepository(new FsAdapter(tempDir()));
    registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
    registry.add({
      id: 'claude-code-casa',
      provider: 'claude-code',
      label: 'Casa',
      auth: 'subscription',
    });
    expect(new ListService(registry).execute()).toStrictEqual({
      ok: true,
      value: {
        connections: [
          { id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' },
          { id: 'claude-code-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' },
        ],
      },
    });
  });

  test('[CNLISS-BUS-U03] an unreadable registry fails the same way', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'connections.yaml'), 'version: 0\nconnections: []\n');
    const service = new ListService(new RegistryRepository(new FsAdapter(dir)));
    expect(service.execute()).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-connections',
        message: 'connections.yaml: version: Invalid input: expected 1',
      },
    });
  });
});
