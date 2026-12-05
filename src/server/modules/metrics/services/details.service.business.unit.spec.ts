import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import { ScriptedMock as ClockMock } from '../../../shared/providers/clock/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { ScriptedMock as GithubMock } from '../../../shared/providers/code-host/mocks/scripted.mock';
import { AccountsRepository } from '../../code-host/repositories/accounts.repository';
import { DetailsService } from './details.service';

const root = mkdtempSync(join(tmpdir(), 'verbo-pull-details-'));
afterEach(() => rmSync(root, { recursive: true, force: true }));
const URL = 'https://github.com/ana/loja/pull/7';
const NOW = '2026-12-01T12:00:00.000Z';
const pull = {
  title: 'Corrige o login',
  state: 'closed',
  draft: false,
  merged: true,
  merged_at: '2026-11-30T12:00:00Z',
  created_at: '2026-11-29T12:00:00Z',
  user: { login: 'ana' },
  head: { ref: 'verbo/login', sha: 'a'.repeat(40) },
  base: { ref: 'main' },
  additions: 120,
  deletions: 34,
  changed_files: 5,
  commits: 2,
  comments: 1,
  review_comments: 2,
};
const runs = {
  check_runs: [
    { status: 'completed', conclusion: 'success' },
    { status: 'completed', conclusion: 'failure' },
    { status: 'in_progress', conclusion: null },
    { status: 'completed', conclusion: 'skipped' },
  ],
};
const reviews = [
  { user: { login: 'bia' }, state: 'CHANGES_REQUESTED' },
  { user: { login: 'bia' }, state: 'APPROVED' },
  { user: { login: 'caio' }, state: 'COMMENTED' },
];

/** As contas desta máquina com uma só, conectada. */
function accountsWith(id: string): AccountsRepository {
  const accounts = new AccountsRepository(new FsAdapter(join(root, 'private')), new GithubMock());
  accounts.put({ id, login: id });
  return accounts;
}

describe('DetailsService', () => {
  test('[DETAIL-BUS-U01] reads the PR, the checks of its last commit and the latest review of each reviewer', async () => {
    const github = new GithubMock({
      reads: [ok(JSON.stringify(pull)), ok(JSON.stringify(runs)), ok(JSON.stringify(reviews))],
    });
    const service = new DetailsService(github, accountsWith('github'), new ClockMock(NOW, []));
    expect(await service.execute(URL)).toStrictEqual({
      ok: true,
      value: {
        title: 'Corrige o login',
        state: 'merged',
        draft: false,
        author: 'ana',
        head: 'verbo/login',
        base: 'main',
        additions: 120,
        deletions: 34,
        changedFiles: 5,
        commits: 2,
        comments: 3,
        createdAt: '2026-11-29T12:00:00Z',
        checks: { passed: 1, failed: 1, pending: 1, skipped: 1 },
        review: 'approved',
      },
    });
    expect(github.calls.map((call) => call.method === 'read' && call.args)).toStrictEqual([
      ['api', 'repos/ana/loja/pulls/7'],
      ['api', `repos/ana/loja/commits/${'a'.repeat(40)}/check-runs?per_page=100`],
      ['api', 'repos/ana/loja/pulls/7/reviews?per_page=100'],
    ]);
  });

  test('[DETAIL-BUS-U02] asks again only after a minute: hovering twice reuses the answer', async () => {
    const github = new GithubMock({
      reads: [ok(JSON.stringify(pull)), ok('{}'), ok('[]')],
    });
    const service = new DetailsService(github, accountsWith('github'), new ClockMock(NOW, []));
    const first = await service.execute(URL);
    const again = await service.execute(URL);
    expect(again).toStrictEqual(first);
    expect(first.ok && first.value.checks).toStrictEqual({
      passed: 0,
      failed: 0,
      pending: 0,
      skipped: 0,
    });
    expect(first.ok && first.value.review).toBe('none');
    expect(github.calls.length).toBe(3);
  });

  test('[DETAIL-BUS-U03] without an account that can read the PR, says so', async () => {
    const github = new GithubMock({ read: fail({ code: 'gh-failed', message: 'Not Found' }) });
    const service = new DetailsService(github, accountsWith('github'), new ClockMock(NOW, []));
    expect(await service.execute(URL)).toStrictEqual({
      ok: false,
      error: {
        code: 'github-unavailable',
        message: 'Nenhuma conta do GitHub conectada tem acesso a este PR.',
      },
    });
  });
});
