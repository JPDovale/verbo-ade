import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AddService } from '../services/add.service';
import { AddHandler } from './add.handler';
import { ScriptedMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from '../services/runtime.service';
import { JoinService } from '../services/join.service';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-handler-'));
  dirs.push(dir);
  return dir;
}

function handler(): AddHandler {
  const dir = tempDir();
  return new AddHandler(
    new JoinService(
      new AddService(
        new RegistryRepository(new FsAdapter(dir)),
        new MemoryMock(),
        new FsAdapter(dir),
        new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
      ),
      new TransportMock(),
    ),
  );
}

describe('AddHandler (contract)', () => {
  test('[CNADDH-CTR-U01] serves the add operation of the connections contract', () => {
    expect(handler().contract).toBe(connectionsContract.add);
  });

  test('[CNADDH-CTR-U02] what comes back through the IPC is the output of the contract, without the key', async () => {
    expect(
      await dispatch(handler(), {
        provider: 'claude-code',
        label: 'Ação',
        auth: 'api-key',
        apiKey: 'sk-1',
      }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-acao', provider: 'claude-code', label: 'Ação', auth: 'api-key' },
    });
  });
});
