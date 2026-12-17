import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { BindingsRepository } from '../repositories/bindings.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { RemoveService } from '../services/remove.service';
import { RemoveHandler } from './remove.handler';
import { LeaveService } from '../services/leave.service';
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

/** Um handler sobre uma pasta privada com a conta `codex-trabalho`. */
function handler(): RemoveHandler {
  const documents = new FsAdapter(tempDir());
  const registry = new RegistryRepository(documents);
  registry.add({
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    auth: 'subscription',
  });
  return new RemoveHandler(
    new LeaveService(
      new RemoveService(registry, new MemoryMock(), documents, new BindingsRepository(documents)),
      new TransportMock(),
    ),
  );
}

describe('RemoveHandler', () => {
  test('[CNREMH-BUS-U01] answers the id of the account the service removes', async () => {
    const removal = handler();
    expect(await removal.handle({ id: 'codex-trabalho' })).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho' },
    });
    expect(await removal.handle({ id: 'codex-trabalho' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-trabalho".' },
    });
  });

  test('[CNREMH-BUS-U02] a failure of the service is the answer', async () => {
    expect(await handler().handle({ id: 'codex-fantasma' })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
  });
});
