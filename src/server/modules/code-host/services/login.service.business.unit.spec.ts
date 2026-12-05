import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail } from '../../../../shared/kernel/result';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import {
  ScriptedMock,
  type CodeHostScript,
} from '../../../shared/providers/code-host/mocks/scripted.mock';
import { AccountsRepository } from '../repositories/accounts.repository';
import { FlowsRepository } from '../repositories/flows.repository';
import { LoginService } from './login.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-github-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world(script: CodeHostScript = {}) {
  const dir = folder();
  const accounts = new AccountsRepository(new FsAdapter(dir), new ScriptedMock());
  const github = new ScriptedMock(script);
  const flows = new FlowsRepository();
  return {
    dir,
    accounts,
    github,
    flows,
    login: new LoginService(accounts, github, flows, new FixedMock()),
  };
}

describe('LoginService (github)', () => {
  test('[GHLOGN-BUS-U01] a new account gets a folder of its own and the login shows the page and the code, without registering it yet', async () => {
    const { dir, accounts, github, flows, login } = world();
    expect(await login.execute()).toStrictEqual({
      ok: true,
      value: { id: 'github-t1', url: 'https://github.com/login/device', code: 'ABCD-1234' },
    });
    expect(github.calls).toStrictEqual([
      { method: 'login', home: join(dir, 'github', 'github-t1') },
    ]);
    expect(flows.find('github-t1')?.code).toBe('ABCD-1234');
    expect(accounts.all()).toStrictEqual({ ok: true, value: [] });
  });

  test('[GHLOGN-BUS-U02] an account that exists signs in again in its folder; one that does not exist is refused', async () => {
    const { dir, accounts, github, login } = world();
    accounts.put({ id: 'github-t7', login: 'ana' });
    expect((await login.execute('github-t7')).ok).toBe(true);
    expect(github.calls).toStrictEqual([
      { method: 'login', home: join(dir, 'github', 'github-t7') },
    ]);
    expect(await login.execute('github-t9')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta do GitHub "github-t9".' },
    });
  });

  test('[GHLOGN-BUS-U03] a login that does not start leaves nothing of a new account, and keeps the folder of an old one', async () => {
    const broken = { code: 'login-failed', message: 'O gh não está instalado.' };
    const { dir, accounts, login } = world({ login: fail(broken) });
    accounts.put({ id: 'github-t7', login: 'ana' });
    expect(await login.execute()).toStrictEqual({ ok: false, error: broken });
    expect(existsSync(join(dir, 'github', 'github-t1'))).toBe(false);
    expect(await login.execute('github-t7')).toStrictEqual({ ok: false, error: broken });
    expect(existsSync(join(dir, 'github', 'github-t7'))).toBe(true);
  });
});
