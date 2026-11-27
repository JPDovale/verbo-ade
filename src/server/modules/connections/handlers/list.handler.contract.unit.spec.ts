import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { RegistryRepository } from '../repositories/registry.repository';
import { ListService } from '../services/list.service';
import { ListHandler } from './list.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-handler-'));
  dirs.push(dir);
  return dir;
}

describe('ListHandler (contract)', () => {
  test('[CNLISH-CTR-U01] serves the list operation of the connections contract', () => {
    const handler = new ListHandler(
      new ListService(new RegistryRepository(new FsAdapter(tempDir()))),
    );
    expect(handler.contract).toBe(connectionsContract.list);
  });

  test('[CNLISH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    const registry = new RegistryRepository(new FsAdapter(tempDir()));
    registry.add({
      id: 'claude-code-casa',
      provider: 'claude-code',
      label: 'Casa',
      auth: 'subscription',
    });
    expect(await dispatch(new ListHandler(new ListService(registry)), {})).toStrictEqual({
      ok: true,
      value: {
        connections: [
          { id: 'claude-code-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' },
        ],
      },
    });
  });
});
