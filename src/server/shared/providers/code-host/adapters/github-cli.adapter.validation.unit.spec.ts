import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Fail } from '../../../../../shared/kernel/result';
import { QuotaMock, type QuotaScript } from '../../processes/mocks/quota.mock';
import { GithubCliAdapter } from './github-cli.adapter';

/** O adapter sobre uma conta de mentira que modela a cota, no relógio dela. */
function onQuota(script: QuotaScript = {}) {
  const quota = new QuotaMock(script);
  const github = new GithubCliAdapter({ runner: quota, baseEnv: {}, now: () => quota.now });
  return { quota, github };
}

/** A recusa de um comando gh que não só lê. */
function notReadOnly(message: string) {
  return fail({ code: 'not-read-only', message });
}

/** Um PR aberto, como a consulta agrupada o traz (o mínimo que o selo lê). */
const NODE = {
  url: 'https://github.com/ana/loja/pull/3',
  title: 'Filtro',
  state: 'OPEN',
  isDraft: true,
  author: null,
  headRefName: 'b/0',
  baseRefName: 'main',
  additions: 1,
  deletions: 0,
  changedFiles: 1,
  createdAt: '2026-12-10T21:00:00Z',
  reviewDecision: null,
  commits: { totalCount: 1 },
  comments: { totalCount: 0 },
  latestReviews: { nodes: [] },
  tip: { nodes: [{ commit: { statusCheckRollup: null } }] },
};

describe('GithubCliAdapter (github): what the budget refuses', () => {
  test('[GHCLI-VAL-U01] the remaining is read before the first call of each account, again after 60 s when there is a call, and after the read tool', async () => {
    const { quota, github } = onQuota();
    await github.checks('/c', 'ana/loja', 'ana/busca');
    await github.checks('/c', 'ana/loja', 'ana/busca');
    quota.advance(61_000);
    await github.checks('/c', 'ana/loja', 'ana/busca');
    await github.read('/c', ['pr', 'list']);
    await github.checks('/c', 'ana/loja', 'ana/busca');
    await github.checks('/outra', 'ana/loja', 'ana/busca');
    expect(quota.calls.map((args) => args.slice(0, 2).join(' '))).toStrictEqual([
      'api rate_limit',
      'pr checks',
      'pr checks',
      'api rate_limit',
      'pr checks',
      'pr list',
      'api rate_limit',
      'pr checks',
      'api rate_limit',
      'pr checks',
    ]);
  });

  test('[GHCLI-VAL-U02] with the remaining unreadable, the background reads do not run and the asked ones stop at a conservative ceiling, without running gh', async () => {
    const { quota, github } = onQuota({ unreadable: true });
    expect(await github.changes('/c', 'ana/loja')).toStrictEqual(
      fail({
        code: 'quota-low',
        message:
          'A cota de REST do GitHub desta conta não pôde ser lida: as leituras automáticas esperam a próxima leitura (às 22:01 UTC), e as pedidas param no teto do app até 23:00 UTC.',
      }),
    );
    const reads = await Promise.all(
      Array.from({ length: 13 }, () => github.read('/c', ['pr', 'view', '7'])),
    );
    expect(reads.map((read) => read.ok)).toStrictEqual([
      ...Array.from({ length: 12 }, () => true),
      false,
    ]);
    expect(quota.calls.filter((args) => args[0] !== 'api').length).toBe(12);
  });

  test('[GHCLI-VAL-U03] the background reads stop at 30% left, everything stops at 10%, the app spends at most 40% (the background 20%), and a refusal runs no gh', async () => {
    const low = onQuota({ remaining: { graphql: 1600 } });
    const background = await Promise.all(
      Array.from({ length: 60 }, () => low.github.pullsOf('/c', 'ana/loja', ['b/0'])),
    );
    expect(background.filter((read) => read.ok).length).toBe(50);
    expect(background[59]).toStrictEqual(
      fail({
        code: 'quota-low',
        message:
          'A cota de GraphQL do GitHub desta conta está no limite do app (restam 1500 de 5000): volta às 23:00 UTC.',
      }),
    );
    const scarce = onQuota({ remaining: { graphql: 600 } });
    const asked = await Promise.all(
      Array.from({ length: 60 }, () => scarce.github.checks('/c', 'ana/loja', 'b/0')),
    );
    expect(asked.filter((read) => read.ok).length).toBe(50);
    expect(scarce.quota.lowest.graphql).toBe(600 - 50);
    const full = onQuota({ cost: 2 });
    const ceiling = await Promise.all(
      Array.from({ length: 510 }, () => full.github.pullsOf('/c', 'ana/loja', ['b/0'])),
    );
    expect(ceiling.filter((read) => read.ok).length).toBe(500);
    const tool = await Promise.all(
      Array.from({ length: 30 }, () => full.github.read('/c', ['pr', 'view', '7'])),
    );
    expect(tool.filter((read) => read.ok).length).toBe(25);
  });

  test('[GHCLI-VAL-U04] a rate limit blocks that resource of the account until its reset (secondary: 60 s; reset unknown: 15 min); the others, the login and the reading of the remaining go on', async () => {
    const primary = onQuota({ limited: { graphql: 'primary' } });
    const blocked = fail({
      code: 'rate-limited',
      message: 'O GitHub limitou a cota de GraphQL desta conta: volta às 23:00 UTC.',
    });
    expect(await primary.github.checks('/c', 'ana/loja', 'b')).toStrictEqual(blocked);
    expect(await primary.github.checks('/c', 'ana/loja', 'b')).toStrictEqual(blocked);
    expect(await primary.github.hasBranch('/c', 'ana/loja', 'b')).toStrictEqual(ok(true));
    expect(primary.quota.calls.map((args) => args.slice(0, 2).join(' '))).toStrictEqual([
      'api rate_limit',
      'pr checks',
      'api repos/ana/loja/branches/b',
    ]);
    const secondary = onQuota({ limited: { core: 'secondary' } });
    expect(await secondary.github.hasBranch('/c', 'ana/loja', 'b')).toStrictEqual(
      fail({
        code: 'rate-limited',
        message: 'O GitHub limitou a cota de REST desta conta: volta às 22:01 UTC.',
      }),
    );
    await secondary.github.whoami('/c');
    secondary.quota.advance(61_000);
    await secondary.github.hasBranch('/c', 'ana/loja', 'b');
    expect(secondary.quota.calls.map((args) => args.slice(0, 2).join(' '))).toStrictEqual([
      'api rate_limit',
      'api repos/ana/loja/branches/b',
      'api user',
      'api rate_limit',
      'api repos/ana/loja/branches/b',
    ]);
    const blind = onQuota({ unreadable: true, limited: { graphql: 'primary' } });
    expect(await blind.github.checks('/c', 'ana/loja', 'b')).toStrictEqual(
      fail({
        code: 'rate-limited',
        message: 'O GitHub limitou a cota de GraphQL desta conta: volta às 22:15 UTC.',
      }),
    );
  });

  test('[GHCLI-VAL-U05] the read tool refuses --paginate, a --limit above 100 and gh api graphql; a search spends the search quota', async () => {
    const { quota, github } = onQuota();
    const ready = (args: readonly string[]) => github.readable(args, 'ana/loja');
    expect(ready(['pr', 'list', '--paginate'])).toStrictEqual(
      notReadOnly('--paginate não roda aqui: peça uma página (até 100 itens) de cada vez.'),
    );
    const many = notReadOnly('--limit vai até 100 aqui: peça menos itens de cada vez.');
    expect(ready(['pr', 'list', '--limit', '200'])).toStrictEqual(many);
    expect(ready(['issue', 'list', '-L101'])).toStrictEqual(many);
    expect(ready(['pr', 'list', '--limit=100'])).toStrictEqual(
      ok(['pr', 'list', '--limit=100', '--repo', 'ana/loja']),
    );
    expect(ready(['api', 'graphql'])).toStrictEqual(
      notReadOnly(
        'gh api graphql não roda aqui: use os comandos do gh (pr, issue, run…) ou a api REST.',
      ),
    );
    await github.read('/c', ['search', 'issues', 'cota']);
    expect(quota.remaining('search')).toBe(29);
  });

  test('[GHCLI-VAL-U06] one hour of every consumer at its maximum, with others spending within the slack: the remaining never goes below 10% and the app stops at its ceiling', async () => {
    const { quota, github } = onQuota({ cost: 3, nodes: { 'b/0': NODE } });
    const branches = Array.from({ length: 30 }, (_, index) => `b/${String(index)}`);
    const refused: string[] = [];
    await quota.during(60 * 60_000, 60_000, async () => {
      quota.outside('graphql', 30);
      quota.outside('core', 30);
      quota.touch();
      const done = await Promise.all([
        ...Array.from({ length: 10 }, () => github.pullsOf('/c', 'ana/loja', branches)),
        ...Array.from({ length: 10 }, () => github.changes('/c', 'ana/loja')),
        github.pulls('/c', 'ana/loja'),
        ...Array.from({ length: 10 }, () => github.checks('/c', 'ana/loja', 'b/1')),
        ...Array.from({ length: 5 }, () => github.read('/c', ['pr', 'view', '7'])),
        github.read('/c', ['search', 'issues', 'cota']),
        github.hasBranch('/c', 'ana/loja', 'b/1'),
        github.failedLog('/c', 'ana/loja', '12'),
      ]);
      refused.push(
        ...done.filter((one): one is Fail<AppError> => !one.ok).map((one) => one.error.code),
      );
    });
    expect([
      quota.lowest.graphql >= 500,
      quota.lowest.core >= 500,
      quota.lowest.search >= 3,
    ]).toStrictEqual([true, true, true]);
    expect(new Set(refused)).toStrictEqual(new Set(['quota-low']));
  });

  test('[GHCLI-VAL-U07] one hour of every consumer at its maximum starting at 40% left: the background stops at 30%, the asked ones at 10%, and the remaining never goes below it', async () => {
    const { quota, github } = onQuota({ remaining: { graphql: 2000, core: 2000 } });
    const background: boolean[] = [];
    // 59 minutos: a janela da cota volta na hora cheia.
    await quota.during(59 * 60_000, 60_000, async () => {
      const done = await Promise.all([
        ...Array.from({ length: 20 }, () => github.pullsOf('/c', 'ana/loja', ['b/0'])),
        ...Array.from({ length: 20 }, () => github.checks('/c', 'ana/loja', 'b/1')),
      ]);
      background.push(...done.slice(0, 20).map((one) => one.ok));
    });
    expect(background.slice(-20)).toStrictEqual(Array.from({ length: 20 }, () => false));
    expect(quota.lowest.graphql >= 500).toBe(true);
  });

  test('[GHCLI-VAL-U08] the read tool counts its worst case only until the next read of the remaining: the ceiling keeps what it really cost, and the actions still run', async () => {
    const { quota, github } = onQuota();
    const reads: boolean[] = [];
    // Uma leitura por segundo, um minuto inteiro: cada uma depois da releitura da anterior.
    await quota.during(60_000, 1_000, async () => {
      reads.push((await github.read('/c', ['pr', 'view', '7'])).ok);
    });
    expect(reads).toStrictEqual(Array.from({ length: 60 }, () => true));
    expect(await github.checks('/c', 'ana/loja', 'b/0')).toStrictEqual(ok([]));
    expect(quota.remaining('graphql')).toBe(5000 - 61);
  });
});
