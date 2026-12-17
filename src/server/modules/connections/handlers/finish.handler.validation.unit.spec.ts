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
import { FinishService } from '../services/finish.service';
import { RuntimeService } from '../services/runtime.service';
import { StatusService } from '../services/status.service';
import { FinishHandler } from './finish.handler';
import { McpsRepository } from '../repositories/mcps.repository';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';

/** Os nomes das contas, para quando o provedor diz o e-mail (os roteiros aqui não dizem). */
const NAMES = new RegistryRepository(new FsAdapter(tmpdir()));

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-handler-'));
  dirs.push(dir);
  return dir;
}

/** Uma pasta privada com a conta `claude-code-pessoal` (por assinatura). */
function account(): { dir: string; accounts: AccountService } {
  const dir = tempDir();
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  registry.add({
    id: 'claude-code-pessoal',
    provider: 'claude-code',
    label: 'Pessoal',
    auth: 'subscription',
  });
  return {
    dir,
    accounts: new AccountService(
      registry,
      new MemoryMock(),
      documents,
      new McpsRepository(new MemoryMock()),
    ),
  };
}

function handler(): FinishHandler {
  return new FinishHandler(
    new FinishService(
      new LoginsRepository(),
      new StatusService(
        account().accounts,
        new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
        NAMES,
      ),
      new TransportMock(),
    ),
  );
}

describe('FinishHandler (validation)', () => {
  test('[CNFINH-VAL-U01] refuses an id that is not kebab-case', async () => {
    expect(await dispatch(handler(), { id: 'claude_code' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'id: Use kebab-case: letras minúsculas, dígitos e hífens.',
      },
    });
  });

  test('[CNFINH-VAL-U02] refuses an input without the id', async () => {
    expect(await dispatch(handler(), { account: 'claude-code-pessoal' })).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message:
          'id: Invalid input: expected string, received undefined; (raiz): Unrecognized key: "account"',
      },
    });
  });

  test('[CNFINH-VAL-U03] refuses an input with fields the contract does not know', async () => {
    expect(await dispatch(handler(), { id: 'claude-code-pessoal', force: true })).toStrictEqual({
      ok: false,
      error: { code: 'invalid-input', message: '(raiz): Unrecognized key: "force"' },
    });
  });
});
