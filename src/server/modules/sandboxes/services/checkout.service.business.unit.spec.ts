import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FixedMock as FixedClock } from '../../../shared/providers/clock/mocks/fixed.mock';
import { ScriptedMock as ScriptedClock } from '../../../shared/providers/clock/mocks/scripted.mock';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FixedMock } from '../../../shared/providers/git/mocks/fixed.mock';
import { CheckoutService } from './checkout.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-sandboxes-checkout-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function world(clock: ClockProvider = new FixedClock()) {
  const repo = folder();
  const copies = folder();
  const git = new FixedMock([repo], 'Ana Souza', { all: ['main', 'feat/login'], current: 'main' });
  return { repo, copies, git, checkout: new CheckoutService(git, new FsAdapter(copies), clock) };
}

describe('CheckoutService', () => {
  test('[CHECKO-BUS-U01] a clean worktree in a folder of its own, with a new branch, still without ports', async () => {
    const { repo, copies, git, checkout } = world();
    expect(
      await checkout.execute({
        project: repo,
        name: 'Tela de Login',
        from: 'main',
        branch: 'tela-login',
      }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: 'tela-de-login-t1',
        project: repo,
        name: 'Tela de Login',
        path: join(copies, 'tela-de-login-t1'),
        from: 'main',
        branch: 'tela-login',
        ports: {},
        open: null,
        prepared: false,
        created: '2026-11-26T12:00:00.000Z',
      },
    });
    expect(git.worktrees).toStrictEqual([
      { path: join(copies, 'tela-de-login-t1'), checkout: { from: 'main', branch: 'tela-login' } },
    ]);
    expect(existsSync(join(copies, 'tela-de-login-t1'))).toBe(true);
  });

  test('[CHECKO-BUS-U02] a folder inside the project uses the root, and a detached HEAD has no branch', async () => {
    const { repo, copies, checkout } = world();
    const copy = await checkout.execute({
      project: join(repo, 'src'),
      name: 'Revisão',
      from: 'feat/login',
      branch: null,
    });
    expect(copy).toStrictEqual({
      ok: true,
      value: {
        id: 'revisao-t1',
        project: repo,
        name: 'Revisão',
        path: join(copies, 'revisao-t1'),
        from: 'feat/login',
        branch: null,
        ports: {},
        open: null,
        prepared: false,
        created: '2026-11-26T12:00:00.000Z',
      },
    });
  });

  test('[CHECKO-BUS-U03] a name without letters or digits becomes sandbox, and the token is cut to 6', async () => {
    const clock = new ScriptedClock('2026-11-27T08:00:00.000Z', ['abcdef123456']);
    const { repo, copies, checkout } = world(clock);
    expect(
      await checkout.execute({ project: repo, name: '!!!', from: 'main', branch: null }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: 'sandbox-abcdef',
        project: repo,
        name: '!!!',
        path: join(copies, 'sandbox-abcdef'),
        from: 'main',
        branch: null,
        ports: {},
        open: null,
        prepared: false,
        created: '2026-11-27T08:00:00.000Z',
      },
    });
    expect(readdirSync(copies)).toStrictEqual(['sandbox-abcdef']);
  });

  test('[CHECKO-BUS-U04] a branch the repository does not have is refused, and no folder is made', async () => {
    const { repo, copies, git, checkout } = world();
    expect(
      await checkout.execute({ project: repo, name: 'X', from: 'dev', branch: 'x' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'unknown-branch', message: 'A branch dev não existe no repositório.' },
    });
    expect(git.worktrees).toStrictEqual([]);
    expect(readdirSync(copies)).toStrictEqual([]);
  });

  test('[CHECKO-BUS-U05] a worktree that does not come out takes its folder away', async () => {
    const { repo, copies, checkout } = world();
    expect(
      await checkout.execute({ project: repo, name: 'Login', from: 'main', branch: 'feat/login' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'worktree-failed',
        message: 'A worktree não nasceu: a branch feat/login já existe.',
      },
    });
    expect(readdirSync(copies)).toStrictEqual([]);
  });

  test('[CHECKO-BUS-U06] a folder outside any repository is refused', async () => {
    const { checkout } = world();
    expect(
      await checkout.execute({ project: '/fora/de/tudo', name: 'X', from: 'main', branch: null }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: '/fora/de/tudo não está num repositório git.' },
    });
  });

  test('[CHECKO-BUS-U07] a clock that fails stops the checkout before any folder', async () => {
    const error = { code: 'clock-failed', message: 'sem relógio' };
    const { repo, copies, checkout } = world(
      new ScriptedClock('2026-11-27T08:00:00.000Z', ['abc'], { now: error }),
    );
    expect(
      await checkout.execute({ project: repo, name: 'X', from: 'main', branch: null }),
    ).toStrictEqual({ ok: false, error });
    expect(readdirSync(copies)).toStrictEqual([]);
  });
});
