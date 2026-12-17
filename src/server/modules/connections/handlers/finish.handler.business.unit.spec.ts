import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { SignInFlow } from '../../../../shared/kernel/command';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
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

/** Um login de mentira que já terminou com `done`. */
function flow(done: Result<void, AppError>): SignInFlow {
  return {
    url: 'https://claude.ai/oauth/authorize',
    needsCode: true,
    answer: () => {},
    cancel: () => {},
    done: Promise.resolve(done),
  };
}

describe('FinishHandler', () => {
  test('[CNFINH-BUS-U01] answers how the account is once the login finishes', async () => {
    const { dir, accounts } = account();
    const claude = new HarnessMock({
      status: ok({ signedIn: true, detail: 'Conectada (claude.ai).' }),
    });
    const logins = new LoginsRepository();
    logins.save('claude-code-pessoal', flow({ ok: true, value: undefined }));
    const handler = new FinishHandler(
      new FinishService(
        logins,
        new StatusService(
          accounts,
          new RuntimeService(claude, new HarnessMock({ harness: 'codex' })),
          NAMES,
        ),
        new TransportMock(),
      ),
    );
    expect(await handler.handle({ id: 'claude-code-pessoal' })).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal', signedIn: true, detail: 'Conectada (claude.ai).' },
    });
    expect(claude.calls).toStrictEqual([
      {
        method: 'status',
        account: {
          home: join(dir, 'connections', 'claude-code-pessoal', 'home'),
          apiKey: undefined,
        },
      },
    ]);
  });

  test('[CNFINH-BUS-U02] a login that did not finish is the answer', async () => {
    const failed = { code: 'login-failed', message: 'O login não terminou: código inválido' };
    const logins = new LoginsRepository();
    logins.save('claude-code-pessoal', flow(fail(failed)));
    const handler = new FinishHandler(
      new FinishService(
        logins,
        new StatusService(
          account().accounts,
          new RuntimeService(new HarnessMock(), new HarnessMock({ harness: 'codex' })),
          NAMES,
        ),
        new TransportMock(),
      ),
    );
    expect(await handler.handle({ id: 'claude-code-pessoal' })).toStrictEqual({
      ok: false,
      error: failed,
    });
  });

  test('[CNFINH-BUS-U03] a failure of the service is the answer', async () => {
    const handler = new FinishHandler(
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
    expect(await handler.handle({ id: 'claude-code-pessoal' })).toStrictEqual({
      ok: false,
      error: { code: 'no-login', message: 'Nenhum login em andamento nesta conta.' },
    });
  });
});
