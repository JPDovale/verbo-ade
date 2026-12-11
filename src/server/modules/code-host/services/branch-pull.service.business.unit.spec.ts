import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { fail, ok } from '../../../../shared/kernel/result';
import type { ChatPull } from '../../../../shared/schemas/pull.schema';
import { FixedMock } from '../../../shared/providers/clock/mocks/fixed.mock';
import {
  ScriptedMock as CodeHostMock,
  type CodeHostCall,
  type CodeHostScript,
} from '../../../shared/providers/code-host/mocks/scripted.mock';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { AccountsRepository } from '../repositories/accounts.repository';
import { PullsRepository } from '../repositories/pulls.repository';
import { BranchPullService } from './branch-pull.service';

const AT = '2026-11-26T12:00:00.000Z';
const START = Date.parse(AT);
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
const PASSED: ChatPull = {
  ...PULL,
  details: { ...PULL.details, checks: { passed: 3, failed: 0, pending: 0, skipped: 0 } },
};
const MERGED: ChatPull = { ...PASSED, details: { ...PASSED.details, state: 'merged' } };

/** Uma pasta sem branch no git: a branch é a que o pedido diz (uma pasta por branch, na mesma conta). */
const LOOSE = ok({ branch: null, origin: 'git@github.com:ana/loja.git', dirty: [] });

/** A cota de uma conta no limite do app. */
const QUOTA = {
  code: 'quota-low',
  message: 'A cota de GraphQL do GitHub desta conta está no limite do app: volta às 13:00 UTC.',
};

/**
 * A hospedagem roteirizada e as contas dela (`logins`), cada uma na sua pasta; as de `tired` estão
 * sem orçamento para as leituras de fundo.
 */
function world(
  script: CodeHostScript = { pull: ok(PULL) },
  logins = ['ana'],
  tired: readonly string[] = [],
) {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-branch-pull-'));
  roots.push(dir);
  const refused = Object.fromEntries(tired.map((login) => [join(dir, 'github', login), QUOTA]));
  const host = new CodeHostMock({ ...script, refused });
  const accounts = new AccountsRepository(new FsAdapter(dir), host);
  logins.forEach((login) => accounts.put({ id: login, login }));
  const clock = new FixedMock(AT);
  const pulls = new BranchPullService(host, accounts, clock, new PullsRepository());
  const homes = logins.map((login) => join(dir, 'github', login));
  return { pulls, host, clock, homes };
}

/** O relógio num instante a tantos minutos do começo. */
function minute(clock: FixedMock, minutes: number): void {
  clock.set(new Date(START + minutes * 60_000).toISOString());
}

/** As chamadas de um método. */
function made(host: CodeHostMock, method: CodeHostCall['method']): CodeHostCall[] {
  return host.calls.filter((call) => call.method === method);
}

/** As branches de cada consulta agrupada. */
function lots(host: CodeHostMock): (readonly string[])[] {
  return host.calls
    .filter(
      (call): call is Extract<CodeHostCall, { method: 'pullsOf' }> => call.method === 'pullsOf',
    )
    .map((call) => call.branches);
}

/**
 * Uma hora: a cada minuto (o relógio anda antes), cada branch é pedida `chats` vezes ao mesmo tempo,
 * como as linhas da barra e o bench à mostra.
 */
async function hour(
  pulls: BranchPullService,
  clock: FixedMock,
  branches: readonly string[],
  chats = 1,
): Promise<void> {
  const reads = branches.flatMap((branch) => Array.from({ length: chats }, () => branch));
  await Array.from({ length: 60 }, (_, index) => index + 1).reduce(async (before, at) => {
    await before;
    minute(clock, at);
    await Promise.all(reads.map((branch) => pulls.execute('/copias', branch)));
  }, Promise.resolve());
}

/** Pede o PR de cada branch ao mesmo tempo. */
function read(pulls: BranchPullService, branches: readonly string[]) {
  return Promise.all(branches.map((branch) => pulls.execute('/copias', branch)));
}

describe('BranchPullService', () => {
  test('[BRPULS-BUS-U01] reads the newest pull request of the branch the folder is on, in the repository of its origin', async () => {
    const { pulls, host, homes } = world();
    expect(await pulls.execute('/copias/busca', 'verbo/antiga')).toStrictEqual(ok(PULL));
    expect(host.calls).toStrictEqual([
      { method: 'checkout', folder: '/copias/busca' },
      { method: 'pause', ms: 250 },
      { method: 'changes', home: homes[0], repository: 'ana/loja' },
      { method: 'pullsOf', home: homes[0], repository: 'ana/loja', branches: ['verbo/busca'] },
    ]);
  });

  test('[BRPULS-BUS-U02] the answer is kept by the state of the pull request: an open one with pending checks is asked again at 2 minutes, not before', async () => {
    const { pulls, host, clock } = world();
    await pulls.execute('/copias/busca', 'verbo/busca');
    minute(clock, 1.5);
    expect(await pulls.execute('/copias/busca', 'verbo/busca')).toStrictEqual(ok(PULL));
    expect(made(host, 'pullsOf').length).toBe(1);
    minute(clock, 2);
    await pulls.execute('/copias/busca', 'verbo/busca');
    expect(made(host, 'pullsOf').length).toBe(2);
  });

  test('[BRPULS-BUS-U03] without an account or outside the code host there is no pull and no call; a failure with nothing before is none', async () => {
    const lonely = world({ pull: ok(PULL) }, []);
    expect(await lonely.pulls.execute('/c', 'b')).toStrictEqual(ok(null));
    expect(lonely.host.calls).toStrictEqual([{ method: 'checkout', folder: '/c' }]);
    const elsewhere = world({
      checkout: ok({ branch: 'x', origin: 'https://gitlab.com/a/b', dirty: [] }),
    });
    expect(await elsewhere.pulls.execute('/c', 'b')).toStrictEqual(ok(null));
    const broken = world({ pull: fail({ code: 'pull-failed', message: 'sem rede' }) });
    expect(await broken.pulls.execute('/c', 'b')).toStrictEqual(ok(null));
  });

  test('[BRPULS-BUS-U04] in an hour without a read nothing is called; with only merged and closed ones, nothing after the first consultation but the detector (at most 20)', async () => {
    const idle = world();
    await Array.from({ length: 60 }, (_, index) => index + 1).reduce(async (before, at) => {
      await before;
      minute(idle.clock, at);
    }, Promise.resolve());
    expect(idle.host.calls).toStrictEqual([]);
    const done = world({ pull: ok(MERGED), checkout: LOOSE });
    await hour(done.pulls, done.clock, ['a', 'b', 'c']);
    expect(made(done.host, 'pullsOf').length).toBe(1);
    expect(made(done.host, 'changes').length).toBe(20);
  });

  test('[BRPULS-BUS-U05] with nothing changing (the detector unchanged), branches without a pull request are never asked again, and an open one without pending checks only at its 30 minutes', async () => {
    const quiet = world({
      checkout: LOOSE,
      branches: { none: null, gone: MERGED, open: PASSED },
    });
    await hour(quiet.pulls, quiet.clock, ['none', 'gone', 'open']);
    expect(lots(quiet.host)).toStrictEqual([['none', 'gone', 'open'], ['open']]);
    expect(made(quiet.host, 'changes').length).toBe(20);
  });

  test('[BRPULS-BUS-U06] three open ones with pending checks that do not change are asked only at 2, 4, 8 and 10 minutes, all in the same lot', async () => {
    const { pulls, host, clock } = world({ pull: ok(PULL), checkout: LOOSE });
    await hour(pulls, clock, ['a', 'b', 'c']);
    expect(lots(host)).toStrictEqual(Array.from({ length: 8 }, () => ['a', 'b', 'c']));
  });

  test('[BRPULS-BUS-U07] an event of the app is one consultation and no more', async () => {
    const known = new PullsRepository();
    const host = new CodeHostMock({ pull: ok(MERGED), checkout: LOOSE });
    const dir = mkdtempSync(join(tmpdir(), 'verbo-branch-pull-'));
    roots.push(dir);
    const accounts = new AccountsRepository(new FsAdapter(dir), host);
    accounts.put({ id: 'ana', login: 'ana' });
    const clock = new FixedMock(AT);
    const pulls = new BranchPullService(host, accounts, clock, known);
    await pulls.execute('/copias', 'a');
    minute(clock, 1);
    known.forget('ana/loja', 'a');
    await hour(pulls, clock, ['a']);
    expect(made(host, 'pullsOf').length).toBe(2);
  });

  test('[BRPULS-BUS-U08] ten times the chats and the branches (within a lot) make the same number of calls', async () => {
    const few = world({ pull: ok(PULL), checkout: LOOSE });
    await hour(few.pulls, few.clock, ['a', 'b', 'c']);
    const many = world({ pull: ok(PULL), checkout: LOOSE });
    const thirty = Array.from({ length: 30 }, (_, index) => `b/${String(index)}`);
    await hour(many.pulls, many.clock, thirty, 10);
    expect([made(few.host, 'pullsOf').length, made(many.host, 'pullsOf').length]).toStrictEqual([
      8, 8,
    ]);
    expect([made(few.host, 'changes').length, made(many.host, 'changes').length]).toStrictEqual([
      20, 20,
    ]);
  });

  test('[BRPULS-BUS-U09] ten reads of the same branch at the same time are one consultation, with the same answer', async () => {
    const { pulls, host } = world();
    const reads = await Promise.all(
      Array.from({ length: 10 }, () => pulls.execute('/copias/busca', 'verbo/busca')),
    );
    expect(reads).toStrictEqual(Array.from({ length: 10 }, () => ok(PULL)));
    expect(made(host, 'pullsOf').length).toBe(1);
  });

  test('[BRPULS-BUS-U10] 51 branches read together are two lots, of 50 and of 1', async () => {
    const { pulls, host } = world({ pull: ok(PULL), checkout: LOOSE });
    const branches = Array.from({ length: 51 }, (_, index) => `b/${String(index)}`);
    await Promise.all(branches.map((branch) => pulls.execute('/copias', branch)));
    expect(lots(host).map((lot) => lot.length)).toStrictEqual([50, 1]);
  });

  test('[BRPULS-BUS-U11] a failure keeps the last answer, and the many reads in the next 2 minutes make no other try', async () => {
    const { pulls, host, clock } = world({
      looks: [ok(PULL), fail({ code: 'pull-failed', message: 'sem rede' }), ok(PASSED)],
    });
    await pulls.execute('/copias/busca', 'b');
    minute(clock, 2);
    expect(await pulls.execute('/copias/busca', 'b')).toStrictEqual(ok(PULL));
    minute(clock, 3);
    await pulls.execute('/copias/busca', 'b');
    minute(clock, 3.5);
    await pulls.execute('/copias/busca', 'b');
    expect(made(host, 'pullsOf').length).toBe(2);
    minute(clock, 4);
    expect(await pulls.execute('/copias/busca', 'b')).toStrictEqual(ok(PASSED));
  });

  test('[BRPULS-BUS-U12] without budget the last answer stays, and nothing is asked until the next deadline', async () => {
    const { pulls, host, clock } = world({ looks: [ok(PULL), fail(QUOTA)] });
    await pulls.execute('/copias/busca', 'b');
    minute(clock, 2);
    expect(await pulls.execute('/copias/busca', 'b')).toStrictEqual(ok(PULL));
    minute(clock, 3);
    expect(await pulls.execute('/copias/busca', 'b')).toStrictEqual(ok(PULL));
    expect(made(host, 'pullsOf').length).toBe(2);
  });

  test('[BRPULS-BUS-U13] "no pull request" from the first of two accounts is final (one call); a first account without budget passes to the second', async () => {
    const two = world({ pull: ok(null) }, ['ana', 'bia']);
    expect(await two.pulls.execute('/copias/busca', 'b')).toStrictEqual(ok(null));
    expect(made(two.host, 'pullsOf').length).toBe(1);
    const spent = world({ pull: ok(PULL) }, ['ana', 'bia'], ['ana']);
    expect(await spent.pulls.execute('/copias/busca', 'b')).toStrictEqual(ok(PULL));
    expect(made(spent.host, 'pullsOf').map((call) => 'home' in call && call.home)).toStrictEqual(
      spent.homes,
    );
  });
  test('[BRPULS-BUS-U14] a branch asked for the first time is consulted at once, with the detector unchanged (304) or without it among the listed ones', async () => {
    const script = { pull: ok(MERGED), checkout: LOOSE, branches: { c: PULL } };
    const unchanged = world(script);
    const listed = ok({ changed: true, stamps: new Map([['z', '9@2026-11-26T12:05:00Z']]) });
    const elsewhere = world({ ...script, changes: [listed] });
    await read(unchanged.pulls, ['a', 'b']);
    await read(elsewhere.pulls, ['a', 'b']);
    minute(unchanged.clock, 10);
    minute(elsewhere.clock, 10);
    expect(await read(unchanged.pulls, ['a', 'b', 'c'])).toStrictEqual([
      ok(MERGED),
      ok(MERGED),
      ok(PULL),
    ]);
    expect(await read(elsewhere.pulls, ['a', 'b', 'c'])).toStrictEqual([
      ok(MERGED),
      ok(MERGED),
      ok(PULL),
    ]);
    expect([lots(unchanged.host), lots(elsewhere.host)]).toStrictEqual([
      [['a', 'b'], ['c']],
      [['a', 'b'], ['c']],
    ]);
    expect([
      made(unchanged.host, 'changes').length,
      made(elsewhere.host, 'changes').length,
    ]).toStrictEqual([2, 2]);
  });
});
