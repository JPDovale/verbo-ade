import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { BindingsRepository } from '../repositories/bindings.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { LeaveService } from './leave.service';
import { RemoveService } from './remove.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** O serviço sobre uma pasta privada com a conta `codex-casa`, com quem avisa os clientes. */
function leaving(): { leave: LeaveService; transport: TransportMock } {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-leave-'));
  dirs.push(dir);
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  registry.add({ id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' });
  const transport = new TransportMock();
  const remove = new RemoveService(
    registry,
    new MemoryMock(),
    documents,
    new BindingsRepository(documents),
  );
  return { leave: new LeaveService(remove, transport), transport };
}

describe('LeaveService', () => {
  test('[LEAVE-BUS-U01] an account that goes away is removed, and the clients are told once', () => {
    const { leave, transport } = leaving();
    expect(leave.execute('codex-casa')).toStrictEqual({ ok: true, value: 'codex-casa' });
    expect(transport.published).toStrictEqual([{ name: 'connections:changed', data: {} }]);
  });

  test('[LEAVE-BUS-U02] an account that is not there is the error, and nobody is told', () => {
    const { leave, transport } = leaving();
    expect(leave.execute('codex-fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
    expect(transport.published).toStrictEqual([]);
  });
});
