import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import {
  ScriptedMock,
  type CodeHostScript,
} from '../../../shared/providers/code-host/mocks/scripted.mock';
import { AccountsRepository } from '../repositories/accounts.repository';
import { FlowsRepository } from '../repositories/flows.repository';
import { FinishService } from './finish.service';
import { LoginService } from './login.service';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';

/** Um login que terminou bem. */
const DONE: Result<void, AppError> = { ok: true, value: undefined };

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-github-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta privada com um login (de uma conta nova, ou da `github-t7`) já começado. */
async function world(script: CodeHostScript, id?: string) {
  const dir = folder();
  const accounts = new AccountsRepository(new FsAdapter(dir), new ScriptedMock());
  accounts.put({ id: 'github-t7', login: 'ana' });
  const github = new ScriptedMock(script);
  const flows = new FlowsRepository();
  await new LoginService(accounts, github, flows, new FixedMock()).execute(id);
  const transport = new TransportMock();
  const finish = new FinishService(flows, github, accounts, transport);
  return { dir, accounts, github, flows, finish, transport };
}

describe('FinishService (github)', () => {
  test('[GHFINI-BUS-U01] when the login ends well, the account is registered with the login gh says', async () => {
    const { dir, accounts, github, flows, finish } = await world({
      done: DONE,
      whoami: ok('bia'),
    });
    expect(await finish.execute('github-t1')).toStrictEqual({
      ok: true,
      value: { id: 'github-t1', signedIn: true, login: 'bia', detail: 'Conectado como bia.' },
    });
    expect(accounts.all()).toStrictEqual({
      ok: true,
      value: [
        { id: 'github-t7', login: 'ana' },
        { id: 'github-t1', login: 'bia' },
      ],
    });
    expect(github.calls[1]).toStrictEqual({
      method: 'whoami',
      home: join(dir, 'github', 'github-t1'),
    });
    expect(flows.find('github-t1')).toBeUndefined();
  });

  test('[GHFINI-BUS-U02] signing in again renames the account to the login of now', async () => {
    const { accounts, finish } = await world({ done: DONE, whoami: ok('ana-souza') }, 'github-t7');
    expect((await finish.execute('github-t7')).ok).toBe(true);
    expect(accounts.all()).toStrictEqual({
      ok: true,
      value: [{ id: 'github-t7', login: 'ana-souza' }],
    });
  });

  test('[GHFINI-BUS-U03] a login that fails, or that no one confirms, leaves nothing of a new account', async () => {
    const expired = { code: 'login-failed', message: 'O código expirou.' };
    const failed = await world({ done: fail(expired) });
    const nobody = await world({ done: DONE, whoami: ok(null) });
    expect(await failed.finish.execute('github-t1')).toStrictEqual({ ok: false, error: expired });
    expect(existsSync(join(failed.dir, 'github', 'github-t1'))).toBe(false);
    expect(await nobody.finish.execute('github-t1')).toStrictEqual({
      ok: true,
      value: {
        id: 'github-t1',
        signedIn: false,
        login: null,
        detail: 'O GitHub não confirmou o login.',
      },
    });
    expect(existsSync(join(nobody.dir, 'github', 'github-t1'))).toBe(false);
    expect(nobody.accounts.all()).toStrictEqual({
      ok: true,
      value: [{ id: 'github-t7', login: 'ana' }],
    });
  });

  test('[GHFINI-BUS-U04] an old account whose login fails keeps its folder; with no login running, it says so', async () => {
    const offline = { code: 'github-failed', message: 'Sem rede.' };
    const { dir, finish } = await world({ done: DONE, whoami: fail(offline) }, 'github-t7');
    expect(await finish.execute('github-t7')).toStrictEqual({ ok: false, error: offline });
    expect(existsSync(join(dir, 'github', 'github-t7'))).toBe(true);
    expect(await finish.execute('github-t7')).toStrictEqual({
      ok: false,
      error: { code: 'no-login', message: 'Nenhum login do GitHub em andamento nesta conta.' },
    });
  });

  test('[GHFINI-BUS-U05] a login that ends well tells the clients once; one that fails, or none, tells nothing', async () => {
    const good = await world({ done: DONE, whoami: ok('bia') });
    const bad = await world({ done: fail({ code: 'login-failed', message: 'expirou' }) });
    await good.finish.execute('github-t1');
    await good.finish.execute('github-t1');
    await bad.finish.execute('github-t1');
    expect(good.transport.published).toStrictEqual([{ name: 'code-host:changed', data: {} }]);
    expect(bad.transport.published).toStrictEqual([]);
  });
});
