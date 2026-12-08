import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { ChatPull } from '../../../../shared/schemas/pull.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import {
  ScriptedMock as CodeHostMock,
  type CodeHostScript,
} from '../../../shared/providers/code-host/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { AccountsRepository } from '../repositories/accounts.repository';
import { BranchPullService } from './branch-pull.service';

const AT = '2026-11-26T12:00:00.000Z';
const roots: string[] = [];

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const PULL: ChatPull = {
  url: 'https://github.com/ana/loja/pull/7',
  details: {
    title: 'Busca por datas',
    state: 'open',
    draft: false,
    author: 'ana',
    head: 'verbo/busca',
    base: 'main',
    additions: 12,
    deletions: 3,
    changedFiles: 2,
    commits: 1,
    comments: 0,
    createdAt: AT,
    checks: { passed: 2, failed: 0, pending: 1, skipped: 0 },
    review: 'none',
  },
};

/** A hospedagem roteirizada e as contas dela (`logins`), cada uma na sua pasta. */
function world(script: CodeHostScript = { pull: ok(PULL) }, logins = ['ana']) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-branch-pull-'));
  roots.push(dir);
  const host = new CodeHostMock(script);
  const accounts = new AccountsRepository(new FsAdapter(dir), host);
  logins.forEach((login) => accounts.put({ id: login, login }));
  const clock = new FixedMock(AT);
  return { pulls: new BranchPullService(host, accounts, clock), host, clock };
}

describe('BranchPullService', () => {
  test('[BRPULS-BUS-U01] reads the newest pull request of the branch the folder is on, in the repository of its origin', async () => {
    const { pulls, host } = world();
    expect(await pulls.execute('/copias/busca', 'verbo/antiga')).toStrictEqual(ok(PULL));
    expect(host.calls).toStrictEqual([
      { method: 'checkout', folder: '/copias/busca' },
      { method: 'pullOf', repository: 'ana/loja', branch: 'verbo/busca' },
    ]);
  });

  test('[BRPULS-BUS-U02] the answer is kept for a moment; after it the code host is asked again', async () => {
    const { pulls, host, clock } = world();
    await pulls.execute('/copias/busca', 'verbo/busca');
    await pulls.execute('/copias/busca', 'verbo/busca');
    clock.set('2026-11-26T12:00:31.000Z');
    await pulls.execute('/copias/busca', 'verbo/busca');
    expect(host.calls.filter(({ method }) => method === 'pullOf')).toHaveLength(2);
  });

  test('[BRPULS-BUS-U03] without an account that sees it, outside the code host or with a failure, there is no pull', async () => {
    expect(await world({ pull: ok(PULL) }, []).pulls.execute('/c', 'b')).toStrictEqual(ok(null));
    const elsewhere = world({
      checkout: ok({ branch: 'x', origin: 'https://gitlab.com/a/b', dirty: [] }),
    });
    expect(await elsewhere.pulls.execute('/c', 'b')).toStrictEqual(ok(null));
    const broken = world({ pull: fail({ code: 'pull-failed', message: 'sem rede' }) });
    expect(await broken.pulls.execute('/c', 'b')).toStrictEqual(ok(null));
  });
});
