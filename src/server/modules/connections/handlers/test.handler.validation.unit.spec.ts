import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as ClaudeMock } from '../../../shared/providers/claude-code/mocks/scripted.mock';
import { ScriptedMock as CodexMock } from '../../../shared/providers/codex/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from '../services/account.service';
import { RuntimeService } from '../services/runtime.service';
import { TestService } from '../services/test.service';
import { TestHandler } from './test.handler';
import { McpsRepository } from '../repositories/mcps.repository';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-handler-'));
  dirs.push(dir);
  return dir;
}

/** Uma pasta privada com a conta `codex-trabalho` (API key). */
function account(): { dir: string; accounts: AccountService } {
  const dir = tempDir();
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  return {
    dir,
    accounts: new AccountService(
      registry,
      new MemoryMock({ 'codex-trabalho': 'sk-1' }),
      documents,
      new McpsRepository(new MemoryMock()),
    ),
  };
}

function handler(): TestHandler {
  return new TestHandler(
    new TestService(account().accounts, new RuntimeService(new ClaudeMock(), new CodexMock())),
  );
}

describe('TestHandler (validation)', () => {
  test('[CNTESH-VAL-U01] refuses an id that is not kebab-case', async () => {
    expect(await dispatch(handler(), { id: 'codex_trabalho' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[CNTESH-VAL-U02] refuses an input without the id', async () => {
    expect(await dispatch(handler(), { account: 'codex-trabalho' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'id: Invalid input: expected string, received undefined; (raiz): Unrecognized key: "account"',
      },
    });
  });

  test('[CNTESH-VAL-U03] refuses an empty prompt', async () => {
    expect(await dispatch(handler(), { id: 'codex-trabalho', prompt: '' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'prompt: Too small: expected string to have >=1 characters',
      },
    });
  });

  test('[CNTESH-VAL-U04] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(), { id: 'codex-trabalho', cwd: '/tmp' })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "cwd"' },
    });
  });
});
