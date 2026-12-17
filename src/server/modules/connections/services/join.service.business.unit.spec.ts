import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AddService } from './add.service';
import { JoinService } from './join.service';
import { RuntimeService } from './runtime.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O serviço sobre uma pasta privada vazia, com quem avisa os clientes. */
function joining(): { join: JoinService; transport: TransportMock } {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-join-'));
  dirs.push(dir);
  const transport = new TransportMock();
  const add = new AddService(
    new RegistryRepository(new FsAdapter(dir)),
    new MemoryMock(),
    new FsAdapter(dir),
    new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
  );
  return { join: new JoinService(add, transport), transport };
}

describe('JoinService', () => {
  test('[JOIN-BUS-U01] an account that comes in is registered, and the clients are told once', () => {
    const { join: service, transport } = joining();
    expect(
      service.execute({ provider: 'codex', label: 'Casa', auth: 'subscription' }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' },
    });
    expect(transport.published).toStrictEqual([{ name: 'connections:changed', data: {} }]);
  });

  test('[JOIN-BUS-U02] an account refused is the error, and nobody is told', () => {
    const { join: service, transport } = joining();
    expect(
      service.execute({ provider: 'codex', label: '!!!', auth: 'subscription' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-label', message: 'O rótulo precisa ter letras ou dígitos.' },
    });
    expect(transport.published).toStrictEqual([]);
  });
});
