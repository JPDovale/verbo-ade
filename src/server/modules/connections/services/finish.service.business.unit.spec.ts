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
import { AccountService } from './account.service';
import { FinishService } from './finish.service';
import { RuntimeService } from './runtime.service';
import { StatusService } from './status.service';
import { McpsRepository } from '../repositories/mcps.repository';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';

/** Os nomes das contas, para quando o provedor diz o e-mail (os roteiros aqui não dizem). */
const NAMES = new RegistryRepository(new FsAdapter(tmpdir()));

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma conta por assinatura no Claude Code. */
function accounts(): { dir: string; service: AccountService } {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-finish-'));
  dirs.push(dir);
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
    service: new AccountService(
      registry,
      new MemoryMock(),
      documents,
      new McpsRepository(new MemoryMock()),
    ),
  };
}

/** Um login de mentira que termina com `done`. */
function flow(done: Result<void, AppError>): SignInFlow {
  return {
    url: 'https://login.example/authorize',
    needsCode: true,
    answer: () => {},
    cancel: () => {},
    done: Promise.resolve(done),
  };
}

describe('FinishService', () => {
  test('[CNFINS-BUS-U01] waits for the login, forgets it and answers how the account is now', async () => {
    const { dir, service: accountService } = accounts();
    const claude = new HarnessMock({
      status: ok({ signedIn: true, detail: 'Conectada (claude.ai).' }),
    });
    const logins = new LoginsRepository();
    logins.save('claude-code-pessoal', flow({ ok: true, value: undefined }));
    const service = new FinishService(
      logins,
      new StatusService(
        accountService,
        new RuntimeService(claude, new HarnessMock({ harness: 'codex' })),
        NAMES,
      ),
      new TransportMock(),
    );
    expect(await service.execute('claude-code-pessoal')).toStrictEqual({
      ok: true,
      value: { id: 'claude-code-pessoal', signedIn: true, detail: 'Conectada (claude.ai).' },
    });
    expect(logins.find('claude-code-pessoal')).toBe(undefined);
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

  test('[CNFINS-BUS-U02] a login that did not finish is the answer, and is forgotten too', async () => {
    const failed = { code: 'login-failed', message: 'O login não terminou: código inválido' };
    const claude = new HarnessMock();
    const logins = new LoginsRepository();
    logins.save('claude-code-pessoal', flow(fail(failed)));
    const service = new FinishService(
      logins,
      new StatusService(
        accounts().service,
        new RuntimeService(claude, new HarnessMock({ harness: 'codex' })),
        NAMES,
      ),
      new TransportMock(),
    );
    expect(await service.execute('claude-code-pessoal')).toStrictEqual({
      ok: false,
      error: failed,
    });
    expect(logins.find('claude-code-pessoal')).toBe(undefined);
    expect(claude.calls).toStrictEqual([]);
  });

  test('[CNFINS-BUS-U03] an account without a login in progress has nothing to wait for', async () => {
    const claude = new HarnessMock();
    const service = new FinishService(
      new LoginsRepository(),
      new StatusService(
        accounts().service,
        new RuntimeService(claude, new HarnessMock({ harness: 'codex' })),
        NAMES,
      ),
      new TransportMock(),
    );
    expect(await service.execute('claude-code-pessoal')).toStrictEqual({
      ok: false,
      error: { code: 'no-login', message: 'Nenhum login em andamento nesta conta.' },
    });
    expect(claude.calls).toStrictEqual([]);
  });

  test('[CNFINS-BUS-U04] a login that finishes tells the clients once; one that did not, or none, tells nothing', async () => {
    const transport = new TransportMock();
    const logins = new LoginsRepository();
    const service = new FinishService(
      logins,
      new StatusService(
        accounts().service,
        new RuntimeService(
          new HarnessMock({ status: ok({ signedIn: true, detail: 'Conectada.' }) }),
          new HarnessMock({ harness: 'codex' }),
        ),
        NAMES,
      ),
      transport,
    );
    logins.save('claude-code-pessoal', flow(fail({ code: 'login-failed', message: 'não' })));
    await service.execute('claude-code-pessoal');
    await service.execute('claude-code-pessoal');
    logins.save('claude-code-pessoal', flow({ ok: true, value: undefined }));
    await service.execute('claude-code-pessoal');
    expect(transport.published).toStrictEqual([{ name: 'connections:changed', data: {} }]);
  });
});
