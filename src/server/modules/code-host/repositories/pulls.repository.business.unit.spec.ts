import { describe, expect, test } from 'vitest';
import type { ChatPull } from '../../../../shared/schemas/pull.schema';
import type { PullChanges } from '../../../shared/providers/code-host/code-host.provider';
import { PullsRepository } from './pulls.repository';

/** A hora de começo e um instante a tantos minutos dela. */
const START = Date.parse('2026-12-10T22:00:00.000Z');
const at = (minutes: number): number => START + minutes * 60_000;

const REPO = 'ana/loja';

/** Um PR aberto com um check rodando, e as variações dele. */
const PENDING: ChatPull = {
  url: 'https://github.com/ana/loja/pull/7',
  details: {
    title: 'Busca',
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
    createdAt: '2026-12-10T21:00:00.000Z',
    checks: { passed: 1, failed: 0, pending: 1, skipped: 0 },
    review: 'none',
  },
};
const PASSED: ChatPull = {
  ...PENDING,
  details: { ...PENDING.details, checks: { passed: 2, failed: 0, pending: 0, skipped: 0 } },
};
const BARE: ChatPull = {
  ...PENDING,
  details: { ...PENDING.details, checks: { passed: 0, failed: 0, pending: 0, skipped: 0 } },
};
const PUSHED: ChatPull = { ...BARE, details: { ...BARE.details, commits: 2 } };
const MERGED: ChatPull = { ...PASSED, details: { ...PASSED.details, state: 'merged' } };
const CLOSED: ChatPull = { ...PASSED, details: { ...PASSED.details, state: 'closed' } };

/** O estado com o detector já olhado (ou não) e as branches pedidas e respondidas agora. */
function known(
  answers: Readonly<Record<string, ChatPull | null>>,
  changes: PullChanges | null = { changed: true, stamps: new Map() },
) {
  const pulls = new PullsRepository();
  pulls.detected(REPO, changes, at(0));
  Object.entries(answers).forEach(([branch, pull]) => {
    pulls.ask(REPO, branch, at(0));
    pulls.answered(REPO, branch, pull, at(0));
  });
  return pulls;
}

/** As branches `open` e `none` pedidas num instante, e as que venceram nele. */
function asked(pulls: PullsRepository, minutes: number): string[] {
  ['open', 'none'].forEach((branch) => pulls.ask(REPO, branch, at(minutes)));
  return pulls.due(REPO, at(minutes));
}

describe('PullsRepository', () => {
  test('[PULLS-BUS-U01] a branch asked for stays of interest for 3 minutes: after that it is not consulted, and its answer stays', () => {
    const pulls = new PullsRepository();
    expect(pulls.ask(REPO, 'a', at(0))).toBe(undefined);
    expect(pulls.due(REPO, at(0))).toStrictEqual(['a']);
    pulls.answered(REPO, 'a', PENDING, at(0));
    expect(pulls.due(REPO, at(2))).toStrictEqual(['a']);
    expect(pulls.due(REPO, at(3))).toStrictEqual([]);
    expect(pulls.ask(REPO, 'a', at(3))).toStrictEqual(PENDING);
    expect(pulls.due(REPO, at(3))).toStrictEqual(['a']);
  });

  test('[PULLS-BUS-U02] merged and closed never fall due; an open one with pending checks falls due at 2, 4, 8 and 10 minutes while nothing changes, and at 2 again when it does', () => {
    const pulls = known({ merged: MERGED, closed: CLOSED, pending: PENDING });
    const ask = (minutes: number): string[] => {
      ['merged', 'closed', 'pending'].forEach((branch) => pulls.ask(REPO, branch, at(minutes)));
      return pulls.due(REPO, at(minutes));
    };
    expect([ask(0.5), ask(2)]).toStrictEqual([[], ['pending']]);
    pulls.answered(REPO, 'pending', PENDING, at(2));
    expect([ask(5.5), ask(6)]).toStrictEqual([[], ['pending']]);
    pulls.answered(REPO, 'pending', PENDING, at(6));
    expect([ask(13.5), ask(14)]).toStrictEqual([[], ['pending']]);
    pulls.answered(REPO, 'pending', PENDING, at(14));
    expect([ask(23.5), ask(24)]).toStrictEqual([[], ['pending']]);
    pulls.answered(REPO, 'pending', PENDING, at(24));
    expect([ask(33.5), ask(34)]).toStrictEqual([[], ['pending']]);
    pulls.answered(REPO, 'pending', PASSED, at(34));
    pulls.answered(REPO, 'pending', PENDING, at(34));
    expect([ask(35.5), ask(36)]).toStrictEqual([[], ['pending']]);
  });

  test('[PULLS-BUS-U03] with the detector, an open one without pending checks falls due at 30 minutes and one without a pull request never; without it, both at 15', () => {
    const watched = known({ open: PASSED, none: null });
    const blind = known({ open: PASSED, none: null }, null);
    expect([
      asked(watched, 14),
      asked(watched, 15),
      asked(watched, 29),
      asked(watched, 30),
    ]).toStrictEqual([[], [], [], ['open']]);
    expect([asked(blind, 14), asked(blind, 15)]).toStrictEqual([[], ['open', 'none']]);
  });

  test('[PULLS-BUS-U04] an event of the app makes the branch due once: one consultation and no more', () => {
    const pulls = known({ merged: MERGED });
    pulls.forget(REPO, 'merged');
    expect(pulls.due(REPO, at(1))).toStrictEqual(['merged']);
    pulls.answered(REPO, 'merged', MERGED, at(1));
    pulls.ask(REPO, 'merged', at(50));
    expect(pulls.due(REPO, at(50))).toStrictEqual([]);
  });

  test('[PULLS-BUS-U05] after an event or a new commit, an open one with no checks yet is treated as pending until they settle', () => {
    const pulls = known({ pushed: BARE });
    pulls.forget(REPO, 'pushed');
    pulls.answered(REPO, 'pushed', BARE, at(1));
    pulls.ask(REPO, 'pushed', at(3));
    expect(pulls.due(REPO, at(3))).toStrictEqual(['pushed']);
    pulls.answered(REPO, 'pushed', PASSED, at(3));
    pulls.ask(REPO, 'pushed', at(30));
    expect(pulls.due(REPO, at(30))).toStrictEqual([]);
    pulls.answered(REPO, 'pushed', PUSHED, at(30));
    pulls.ask(REPO, 'pushed', at(32));
    expect(pulls.due(REPO, at(32))).toStrictEqual(['pushed']);
  });

  test('[PULLS-BUS-U06] a failure keeps the last answer and waits 2 minutes before the next try, however many reads come', () => {
    const pulls = known({ a: PENDING });
    pulls.ask(REPO, 'a', at(2));
    pulls.failed(REPO, 'a', at(2));
    expect(pulls.answer(REPO, 'a')).toStrictEqual(PENDING);
    expect([pulls.needs(REPO, 'a', at(3)), pulls.needs(REPO, 'a', at(4))]).toStrictEqual([
      true,
      true,
    ]);
    expect([pulls.due(REPO, at(3)), pulls.due(REPO, at(4))]).toStrictEqual([[], ['a']]);
  });

  test('[PULLS-BUS-U07] the detector: a branch whose pull request is new or changed falls due; one off its list, or unchanged, does not; it looks again after 3 minutes', () => {
    const pulls = known({ open: PASSED, none: null, old: PASSED });
    pulls.detected(
      REPO,
      { changed: true, stamps: new Map([['open', '7@2026-12-10T22:00:00Z']]) },
      at(0),
    );
    pulls.detected(
      REPO,
      {
        changed: true,
        stamps: new Map([
          ['open', '7@2026-12-10T22:05:00Z'],
          ['none', '9@2026-12-10T22:05:00Z'],
        ]),
      },
      at(5),
    );
    ['open', 'none', 'old'].forEach((branch) => pulls.ask(REPO, branch, at(5)));
    expect(pulls.due(REPO, at(5))).toStrictEqual(['open', 'none']);
    expect([pulls.stale(REPO, at(7)), pulls.stale(REPO, at(8))]).toStrictEqual([false, true]);
    expect(pulls.needs(REPO, 'old', at(8))).toBe(true);
  });

  test('[PULLS-BUS-U08] the consultation running in a repository is the one the others wait for, until it ends', async () => {
    const pulls = new PullsRepository();
    const { promise, resolve } = Promise.withResolvers<void>();
    const running = pulls.run(REPO, promise);
    expect(pulls.running(REPO)).toBe(running);
    expect(pulls.running('ana/outro')).toBe(undefined);
    resolve();
    await running;
    expect(pulls.running(REPO)).toBe(undefined);
  });
  test('[PULLS-BUS-U09] after the detector says nothing changed, a branch asked for the first time is due at once', () => {
    const pulls = known({ old: MERGED });
    pulls.detected(REPO, { changed: false, stamps: new Map() }, at(3));
    pulls.ask(REPO, 'old', at(4));
    expect(pulls.due(REPO, at(4))).toStrictEqual([]);
    pulls.ask(REPO, 'new', at(4));
    expect(pulls.due(REPO, at(4))).toStrictEqual(['new']);
  });
});
