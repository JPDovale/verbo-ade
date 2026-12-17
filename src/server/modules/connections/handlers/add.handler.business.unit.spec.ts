import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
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

describe('AddHandler', () => {
  test('[CNADDH-BUS-U01] answers the account the service registers, with its key kept', async () => {
    const dir = tempDir();
    const secrets = new MemoryMock();
    const handler = new AddHandler(
      new JoinService(
        new AddService(
          new RegistryRepository(new FsAdapter(dir)),
          secrets,
          new FsAdapter(dir),
          new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
        ),
        new TransportMock(),
      ),
    );
    expect(
      await handler.handle({
        provider: 'codex',
        label: 'Trabalho',
        auth: 'api-key',
        apiKey: 'sk-1',
      }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' },
    });
    expect(secrets.read('codex-trabalho')).toStrictEqual({ ok: true, value: 'sk-1' });
  });

  test('[CNADDH-BUS-U02] a failure of the service is the answer', async () => {
    const dir = tempDir();
    const handler = new AddHandler(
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
    expect(
      await handler.handle({ provider: 'codex', label: '---', auth: 'subscription' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-label', message: 'O rótulo precisa ter letras ou dígitos.' },
    });
  });
});
