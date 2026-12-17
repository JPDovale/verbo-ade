import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { AccountsRepository } from '../repositories/accounts.repository';
import { FlowsRepository } from '../repositories/flows.repository';
import { CancelService } from './cancel.service';
import { LoginService } from './login.service';
import { RecordedMock as TransportMock } from '../../../shared/providers/transport/mocks/recorded.mock';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-github-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('CancelService (github)', () => {
  test('[GHCANC-BUS-U01] cancelling ends gh; a new account loses its folder, an old one keeps it', async () => {
    const dir = folder();
    const accounts = new AccountsRepository(new FsAdapter(dir), new ScriptedMock());
    accounts.put({ id: 'github-t7', login: 'ana' });
    const github = new ScriptedMock();
    const flows = new FlowsRepository();
    const login = new LoginService(accounts, github, flows, new FixedMock());
    await login.execute();
    await login.execute('github-t7');
    const cancel = new CancelService(flows, accounts, new TransportMock());
    expect(cancel.execute('github-t1')).toStrictEqual({ ok: true, value: { id: 'github-t1' } });
    expect(cancel.execute('github-t7')).toStrictEqual({ ok: true, value: { id: 'github-t7' } });
    expect(github.cancelled).toBe(2);
    expect(existsSync(join(dir, 'github', 'github-t1'))).toBe(false);
    expect(existsSync(join(dir, 'github', 'github-t7'))).toBe(true);
    expect(flows.find('github-t7')).toBeUndefined();
  });

  test('[GHCANC-BUS-U02] with no login running nothing changes', () => {
    const cancel = new CancelService(
      new FlowsRepository(),
      new AccountsRepository(new FsAdapter(folder()), new ScriptedMock()),
      new TransportMock(),
    );
    expect(cancel.execute('github-t1')).toStrictEqual({ ok: true, value: { id: 'github-t1' } });
  });

  test('[GHCANC-BUS-U03] a login given up tells the clients once; with no login running, nothing is told', async () => {
    const accounts = new AccountsRepository(new FsAdapter(folder()), new ScriptedMock());
    const flows = new FlowsRepository();
    await new LoginService(accounts, new ScriptedMock(), flows, new FixedMock()).execute();
    const transport = new TransportMock();
    const cancel = new CancelService(flows, accounts, transport);
    cancel.execute('github-t1');
    cancel.execute('github-t1');
    expect(transport.published).toStrictEqual([{ name: 'code-host:changed', data: {} }]);
  });
});
