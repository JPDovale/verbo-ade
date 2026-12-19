import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { ScriptedMock as HarnessMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { LoginsRepository } from '../repositories/logins.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from '../services/account.service';
import { RuntimeService } from '../services/runtime.service';
import { LoginService } from '../services/login.service';
import { LoginHandler } from './login.handler';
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

function handler(): LoginHandler {
  return new LoginHandler(
    new LoginService(
      account().accounts,
      new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
      new LoginsRepository(),
      { headless: false },
    ),
  );
}

describe('LoginHandler (validation)', () => {
  test('[CNLOGH-VAL-U01] refuses an id that is not kebab-case', async () => {
    expect(await dispatch(handler(), { id: 'codex_trabalho' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[CNLOGH-VAL-U02] refuses an input without the id', async () => {
    expect(await dispatch(handler(), { account: 'codex-trabalho' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'id: Invalid input: expected string, received undefined; (raiz): Unrecognized key: "account"',
      },
    });
  });

  test('[CNLOGH-VAL-U03] refuses an id that is not text', async () => {
    expect(await dispatch(handler(), { id: 42 })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Invalid input: expected string, received number',
      },
    });
  });

  test('[CNLOGH-VAL-U04] the input is still only the id: a one-time code in it is refused', async () => {
    expect(
      await dispatch(handler(), { id: 'codex-trabalho', userCode: 'ABCD-1234' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "userCode"' },
    });
  });

  test('[CNLOGH-VAL-U05] refuses a remote that is not a boolean', async () => {
    expect(await dispatch(handler(), { id: 'codex-trabalho', remote: 'sim' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'remote: Invalid input: expected boolean, received string',
      },
    });
  });

  test('[CNLOGH-VAL-U06] accepts the id alone, or with remote', async () => {
    const started = {
      ok: true,
      value: { id: 'codex-trabalho', url: 'https://login.example/authorize', needsCode: false },
    };
    expect(await dispatch(handler(), { id: 'codex-trabalho' })).toStrictEqual(started);
    expect(await dispatch(handler(), { id: 'codex-trabalho', remote: true })).toStrictEqual(
      started,
    );
  });
});
