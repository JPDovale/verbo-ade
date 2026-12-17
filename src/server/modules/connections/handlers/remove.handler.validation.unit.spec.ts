import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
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

describe('RemoveHandler (validation)', () => {
  test('[CNREMH-VAL-U01] refuses an id that is not kebab-case', async () => {
    expect(await dispatch(handler(), { id: 'Codex Trabalho' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[CNREMH-VAL-U02] refuses an input without the id', async () => {
    expect(await dispatch(handler(), {})).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received undefined',
      },
    });
  });

  test('[CNREMH-VAL-U03] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(), { id: 'codex-trabalho', force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
  });
});
