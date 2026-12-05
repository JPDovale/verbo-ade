import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { writeFileSync } from 'node:fs';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { AccountsRepository } from '../repositories/accounts.repository';
import { ListService } from './list.service';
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

describe('ListService (github)', () => {
  test('[GHLIST-BUS-U01] the accounts of this machine, in the order they were connected', () => {
    const accounts = new AccountsRepository(new FsAdapter(folder()), new CodeHostMock());
    accounts.put({ id: 'github-t2', login: 'bia' });
    accounts.put({ id: 'github-t1', login: 'ana' });
    expect(new ListService(accounts).execute()).toStrictEqual({
      ok: true,
      value: {
        accounts: [
          { id: 'github-t2', login: 'bia' },
          { id: 'github-t1', login: 'ana' },
        ],
      },
    });
    expect(existsSync(join(tmpdir(), 'github.yaml'))).toBe(false);
  });

  test('[GHLIST-BUS-U02] a broken file is the answer', () => {
    const dir = folder();
    writeFileSync(join(dir, 'github.yaml'), 'accounts: 3\n');
    expect(
      new ListService(new AccountsRepository(new FsAdapter(dir), new CodeHostMock())).execute().ok,
    ).toBe(false);
  });
});
