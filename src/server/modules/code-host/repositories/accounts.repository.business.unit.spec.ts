import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { writeFileSync } from 'node:fs';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { AccountsRepository } from './accounts.repository';
import { ScriptedMock as CodeHostMock } from '../../../shared/providers/code-host/mocks/scripted.mock';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-github-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('AccountsRepository (github)', () => {
  test('[GHACC-BUS-U01] with no file there are no accounts; put adds or replaces by id, and remove takes one out', () => {
    const accounts = new AccountsRepository(new FsAdapter(folder()), new CodeHostMock());
    expect(accounts.all()).toStrictEqual({ ok: true, value: [] });
    accounts.put({ id: 'github-t1', login: 'ana' });
    accounts.put({ id: 'github-t2', login: 'bia' });
    accounts.put({ id: 'github-t1', login: 'ana-souza' });
    expect(accounts.all()).toStrictEqual({
      ok: true,
      value: [
        { id: 'github-t1', login: 'ana-souza' },
        { id: 'github-t2', login: 'bia' },
      ],
    });
    expect(accounts.find('github-t2')).toStrictEqual({
      ok: true,
      value: { id: 'github-t2', login: 'bia' },
    });
    expect(accounts.find('github-t9')).toStrictEqual({ ok: true, value: null });
    expect(accounts.remove('github-t1')).toStrictEqual({ ok: true, value: 'github-t1' });
    expect(accounts.all()).toStrictEqual({ ok: true, value: [{ id: 'github-t2', login: 'bia' }] });
  });

  test('[GHACC-BUS-U02] each account has a folder of its own, made on demand and discarded with what gh kept in it', () => {
    const dir = folder();
    const accounts = new AccountsRepository(new FsAdapter(dir), new CodeHostMock());
    expect(accounts.home('github-t1')).toStrictEqual({
      ok: true,
      value: join(dir, 'github', 'github-t1'),
    });
    writeFileSync(join(dir, 'github', 'github-t1', 'hosts.yml'), 'github.com: {}\n');
    expect(accounts.discard('github-t1').ok).toBe(true);
    expect(existsSync(join(dir, 'github', 'github-t1'))).toBe(false);
  });

  test('[GHACC-BUS-U03] a file that is not the one of the accounts is told', () => {
    const dir = folder();
    writeFileSync(join(dir, 'github.yaml'), 'version: 2\naccounts: []\n');
    const accounts = new AccountsRepository(new FsAdapter(dir), new CodeHostMock());
    expect(accounts.all().ok).toBe(false);
    expect(accounts.put({ id: 'github-t1', login: 'ana' }).ok).toBe(false);
    expect(accounts.find('github-t1').ok).toBe(false);
    expect(accounts.remove('github-t1').ok).toBe(false);
  });
});
