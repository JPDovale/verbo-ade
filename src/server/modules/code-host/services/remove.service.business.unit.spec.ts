import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { AccountsRepository } from '../repositories/accounts.repository';
import { RemoveService } from './remove.service';
import { ScriptedMock as CodeHostMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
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

describe('RemoveService (github)', () => {
  test('[GHREMO-BUS-U01] takes the account and its folder out of this machine; an unknown one is refused', () => {
    const dir = folder();
    const accounts = new AccountsRepository(new FsAdapter(dir), new CodeHostMock());
    accounts.put({ id: 'github-t1', login: 'ana' });
    accounts.home('github-t1');
    const remove = new RemoveService(accounts, new TransportMock());
    expect(remove.execute('github-t1')).toStrictEqual({ ok: true, value: { id: 'github-t1' } });
    expect(accounts.all()).toStrictEqual({ ok: true, value: [] });
    expect(existsSync(join(dir, 'github', 'github-t1'))).toBe(false);
    expect(remove.execute('github-t1')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há a conta "github-t1".' },
    });
  });

  test('[GHREMO-BUS-U02] an account that goes away tells the clients once; one refused tells nothing', () => {
    const accounts = new AccountsRepository(new FsAdapter(folder()), new CodeHostMock());
    accounts.put({ id: 'github-t1', login: 'ana' });
    const transport = new TransportMock();
    const remove = new RemoveService(accounts, transport);
    remove.execute('github-t1');
    remove.execute('github-t1');
    expect(transport.published).toStrictEqual([{ name: 'code-host:changed', data: {} }]);
  });
});
