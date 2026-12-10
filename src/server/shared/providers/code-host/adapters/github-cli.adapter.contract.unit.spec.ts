import { describe, expect, test } from 'vitest';
import { ok } from '../../../../../shared/kernel/result';
import type { ChatPull } from '../../../../../shared/schemas/pull.schema';
import { QuotaMock, type QuotaScript } from '../../processes/mocks/quota.mock';
import { GithubCliAdapter } from './github-cli.adapter';

/** O adapter sobre uma conta de mentira que modela a cota, no relógio dela. */
function onQuota(script: QuotaScript = {}) {
  const quota = new QuotaMock(script);
  const github = new GithubCliAdapter({ runner: quota, baseEnv: {}, now: () => quota.now });
  return { quota, github };
}

/** O PR mais novo de uma branch como a consulta agrupada o traz. */
const NODE = {
  url: 'https://github.com/ana/loja/pull/12',
  title: 'Busca',
  state: 'MERGED',
  isDraft: false,
  author: { login: 'ana' },
  headRefName: 'ana/busca',
  baseRefName: 'main',
  additions: 10,
  deletions: 2,
  changedFiles: 3,
  createdAt: '2026-11-28T10:00:00Z',
  reviewDecision: '',
  commits: { totalCount: 2 },
  comments: { totalCount: 1 },
  latestReviews: { nodes: [{ state: 'COMMENTED' }] },
  tip: {
    nodes: [
      {
        commit: {
          statusCheckRollup: {
            contexts: {
              checkRunCountsByState: [
                { state: 'SUCCESS', count: 1 },
                { state: 'FAILURE', count: 1 },
                { state: 'IN_PROGRESS', count: 1 },
                { state: 'SKIPPED', count: 1 },
              ],
              statusContextCountsByState: [{ state: 'SUCCESS', count: 1 }],
            },
          },
        },
      },
    ],
  },
};

/** O mesmo PR como o selo o mostra. */
const READ: ChatPull = {
  url: 'https://github.com/ana/loja/pull/12',
  details: {
    title: 'Busca',
    state: 'merged',
    draft: false,
    author: 'ana',
    head: 'ana/busca',
    base: 'main',
    additions: 10,
    deletions: 2,
    changedFiles: 3,
    commits: 2,
    comments: 1,
    createdAt: '2026-11-28T10:00:00Z',
    checks: { passed: 2, failed: 1, pending: 1, skipped: 1 },
    review: 'commented',
  },
};

describe('GithubCliAdapter (github): what the code host answers', () => {
  test('[GHCLI-CTR-U01] pullsOf brings each pull request as the badge shows it: the state, the sizes, the checks counted by state and the review', async () => {
    const { github } = onQuota({ nodes: { 'ana/busca': NODE } });
    expect(await github.pullsOf('/c', 'ana/loja', ['ana/busca', 'ana/nada'])).toStrictEqual(
      ok(
        new Map([
          ['ana/busca', READ],
          ['ana/nada', null],
        ]),
      ),
    );
  });

  test('[GHCLI-CTR-U02] pullsOf asks in lots of 50: 1 and 50 branches are one query, 51 are two; the real cost of each is what is debited', async () => {
    const branches = Array.from({ length: 51 }, (_, index) => `b/${String(index)}`);
    const { quota, github } = onQuota({ nodes: { 'b/0': NODE }, cost: 3 });
    expect(await github.pullsOf('/c', 'ana/loja', ['b/0'])).toStrictEqual(
      ok(new Map([['b/0', READ]])),
    );
    const fifty = await github.pullsOf('/c', 'ana/loja', branches.slice(0, 50));
    const all = await github.pullsOf('/c', 'ana/loja', branches);
    expect([fifty.ok && fifty.value.size, all.ok && all.value.size]).toStrictEqual([50, 51]);
    expect(all.ok && all.value.get('b/50')).toBe(null);
    expect(quota.calls.filter((args) => args[1] === 'graphql').length).toBe(4);
    expect(quota.remaining('graphql')).toBe(5000 - 4 * 3);
  });

  test('[GHCLI-CTR-U03] changes lists the pull requests updated last, conditionally: a 304 is the same stamps, unchanged and free', async () => {
    const { quota, github } = onQuota({
      pulls: [
        { number: 9, branch: 'ana/busca', updated: '2026-12-10T21:00:00Z' },
        { number: 7, branch: 'ana/busca', updated: '2026-12-10T21:30:00Z', state: 'closed' },
        { number: 8, branch: 'ana/filtro', updated: '2026-12-10T20:00:00Z' },
      ],
    });
    const stamps = new Map([
      ['ana/busca', '9@2026-12-10T21:00:00Z'],
      ['ana/filtro', '8@2026-12-10T20:00:00Z'],
    ]);
    expect(await github.changes('/c', 'ana/loja')).toStrictEqual(ok({ changed: true, stamps }));
    expect(await github.changes('/c', 'ana/loja')).toStrictEqual(ok({ changed: false, stamps }));
    expect(quota.remaining('core')).toBe(4999);
    quota.touch();
    expect(await github.changes('/c', 'ana/loja')).toStrictEqual(ok({ changed: true, stamps }));
    expect(quota.remaining('core')).toBe(4998);
    expect(quota.calls.filter((args) => args[1] === '-i').map((args) => args.at(-1))).toStrictEqual(
      [
        'repos/ana/loja/pulls?state=all&sort=updated&direction=desc&per_page=100',
        'repos/ana/loja/pulls?state=all&sort=updated&direction=desc&per_page=100',
        'repos/ana/loja/pulls?state=all&sort=updated&direction=desc&per_page=100',
      ],
    );
  });

  test('[GHCLI-CTR-U04] pulls reads the open pull requests by the api in pages of 100; again, a 304 per page is the list it had, for free', async () => {
    const pulls = Array.from({ length: 150 }, (_, index) => ({
      number: index + 1,
      branch: `b/${String(index + 1)}`,
      updated: '2026-12-10T21:00:00Z',
    }));
    const { quota, github } = onQuota({ pulls });
    const first = await github.pulls('/c', 'ana/loja');
    expect(first.ok && first.value.length).toBe(150);
    expect(first.ok && first.value[149]).toStrictEqual({
      number: 150,
      title: 'PR 150',
      url: 'https://github.com/ana/loja/pull/150',
      draft: false,
      created: '2026-12-10T21:00:00Z',
      branch: 'b/150',
      base: 'main',
      commit: 'sha150',
      ref: 'refs/pull/150/head',
      fork: false,
    });
    expect(await github.pulls('/c', 'ana/loja')).toStrictEqual(first);
    expect(quota.remaining('core')).toBe(4998);
  });
});
