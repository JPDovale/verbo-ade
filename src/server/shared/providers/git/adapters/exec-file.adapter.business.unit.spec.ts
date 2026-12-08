import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { inheritedEnv } from '../../../config/env';
import { ExecFileAdapter } from './exec-file.adapter';

/** Um prazo folgado: nos casos de sempre, o git responde bem antes. */
const OPTIONS = { timeoutMs: 60_000 };

const roots: string[] = [];

function folder(): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'verbo-git-')));
  roots.push(dir);
  return dir;
}

/** Um repositório novo, com o `user.name` dado. */
function repository(name: string): string {
  const dir = folder();
  execFileSync('git', ['init', '-q', dir]);
  execFileSync('git', ['-C', dir, 'config', 'user.name', name]);
  return dir;
}

/** O que o git escreveu, sem a quebra de linha do fim. */
function run(dir: string, ...args: readonly string[]): string {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
}

/** Um repositório com um commit na `main`. */
function committed(): string {
  const dir = folder();
  execFileSync('git', ['init', '-q', '-b', 'main', dir]);
  run(
    dir,
    '-c',
    'user.name=Ana',
    '-c',
    'user.email=ana@example.com',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-q',
    '--allow-empty',
    '-m',
    'início',
  );
  return dir;
}

/** As pastas das worktrees que o git conhece no repositório. */
function worktrees(dir: string): string[] {
  return run(dir, 'worktree', 'list', '--porcelain')
    .split('\n')
    .filter((line) => line.startsWith('worktree '));
}

/**
 * Um repositório com identidade própria e um commit na `main` com o `.gitignore` (que ignora o
 * `node_modules`), o `tracked.txt` e o `staged.txt`.
 */
function project(): string {
  const dir = folder();
  execFileSync('git', ['init', '-q', '-b', 'main', dir]);
  run(dir, 'config', 'user.name', 'Ana');
  run(dir, 'config', 'user.email', 'ana@example.com');
  run(dir, 'config', 'commit.gpgsign', 'false');
  writeFileSync(join(dir, '.gitignore'), 'node_modules/\n');
  writeFileSync(join(dir, 'tracked.txt'), 'v1');
  writeFileSync(join(dir, 'staged.txt'), 'v1');
  run(dir, 'add', '-A');
  run(dir, 'commit', '-q', '-m', 'início');
  return dir;
}

function clones() {
  const origin = folder();
  run(origin, 'init', '--bare', '-q', '-b', 'main');
  const local = project();
  run(local, 'remote', 'add', 'origin', origin);
  run(local, 'push', '-qu', 'origin', 'main');
  const teammate = folder();
  run(teammate, 'clone', '-q', origin, '.');
  run(teammate, 'config', 'user.name', 'Maria');
  run(teammate, 'config', 'user.email', 'maria@example.com');
  run(teammate, 'config', 'commit.gpgsign', 'false');
  return { origin, local, teammate, adapter: new ExecFileAdapter(inheritedEnv(), OPTIONS) };
}

function commitTracked(dir: string, contents: string): string {
  writeFileSync(join(dir, 'tracked.txt'), contents);
  run(dir, 'commit', '-qm', contents, '--', 'tracked.txt');
  return run(dir, 'rev-parse', 'HEAD');
}

/** O conteúdo de um arquivo num commit. */
function shown(dir: string, commit: string, file: string): string {
  return run(dir, 'show', `${commit}:${file}`);
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('ExecFileAdapter', () => {
  test('[GITEFA-BUS-U34] synchronization publishes the selected base commits and preserves uncommitted work', async () => {
    const { origin, local, adapter } = clones();
    const outgoing = commitTracked(local, 'local change');
    writeFileSync(join(local, 'tracked.txt'), 'unsaved change');
    writeFileSync(join(local, 'staged.txt'), 'staged change');
    run(local, 'add', 'staged.txt');
    const status = run(local, 'status', '--porcelain');
    expect(await adapter.syncBase(local, 'main')).toStrictEqual({ ok: true, value: outgoing });
    expect(run(origin, 'rev-parse', 'main')).toBe(outgoing);
    expect(run(local, 'rev-parse', 'origin/main')).toBe(outgoing);
    expect(shown(origin, 'main', 'tracked.txt')).toBe('local change');
    expect(readFileSync(join(local, 'tracked.txt'), 'utf8')).toBe('unsaved change');
    expect(run(local, 'status', '--porcelain')).toBe(status);
  });

  test('[GITEFA-BUS-U35] synchronization pulls the newly published commit into the worktree holding the base', async () => {
    const { local, teammate, adapter } = clones();
    const incoming = commitTracked(teammate, 'remote change');
    run(teammate, 'push', '-q', 'origin', 'main');
    run(local, 'switch', '-qc', 'other-task');
    const copy = join(folder(), 'base checkout');
    run(local, 'worktree', 'add', '-q', copy, 'main');
    expect(await adapter.syncBase(local, 'origin/main')).toStrictEqual({
      ok: true,
      value: incoming,
    });
    expect(run(copy, 'rev-parse', 'HEAD')).toBe(incoming);
    expect(readFileSync(join(copy, 'tracked.txt'), 'utf8')).toBe('remote change');
    expect(run(local, 'branch', '--show-current')).toBe('other-task');
    expect(readFileSync(join(local, 'tracked.txt'), 'utf8')).toBe('v1');
  });

  test('[GITEFA-BUS-U36] synchronization fast-forwards a base that no worktree has checked out', async () => {
    const { local, teammate, adapter } = clones();
    const incoming = commitTracked(teammate, 'remote change');
    run(teammate, 'push', '-q', 'origin', 'main');
    run(local, 'switch', '-qc', 'other-task');
    expect(await adapter.syncBase(local, 'main')).toStrictEqual({ ok: true, value: incoming });
    expect(run(local, 'rev-parse', 'main')).toBe(incoming);
    expect(run(local, 'branch', '--show-current')).toBe('other-task');
    expect(readFileSync(join(local, 'tracked.txt'), 'utf8')).toBe('v1');
  });

  test('[GITEFA-BUS-U37] synchronization merges a base that diverged, like a pull, and publishes the merge', async () => {
    const { origin, local, teammate, adapter } = clones();
    const outgoing = commitTracked(local, 'local change');
    writeFileSync(join(teammate, 'staged.txt'), 'remote change');
    run(teammate, 'commit', '-qam', 'remote change');
    const incoming = run(teammate, 'rev-parse', 'HEAD');
    run(teammate, 'push', '-q', 'origin', 'main');
    writeFileSync(join(local, 'unsaved.txt'), 'unsaved');
    const synced = await adapter.syncBase(local, 'main');
    const merge = run(local, 'rev-parse', 'main');
    expect(synced).toStrictEqual({ ok: true, value: merge });
    expect(run(local, 'rev-parse', 'main^1', 'main^2')).toBe(`${outgoing}\n${incoming}`);
    expect(run(local, 'log', '-1', '--format=%s', 'main')).toBe(
      "Merge remote-tracking branch 'origin/main' into main",
    );
    expect(run(origin, 'rev-parse', 'main')).toBe(merge);
    expect(readFileSync(join(local, 'tracked.txt'), 'utf8')).toBe('local change');
    expect(readFileSync(join(local, 'staged.txt'), 'utf8')).toBe('remote change');
    expect(readFileSync(join(local, 'unsaved.txt'), 'utf8')).toBe('unsaved');
  });

  test('[GITEFA-BUS-U43] a diverged base whose merge conflicts is refused and keeps both sets of commits', async () => {
    const { origin, local, teammate, adapter } = clones();
    const outgoing = commitTracked(local, 'local change');
    const incoming = commitTracked(teammate, 'remote change');
    run(teammate, 'push', '-q', 'origin', 'main');
    expect(await adapter.syncBase(local, 'main')).toStrictEqual({
      ok: false,
      error: {
        code: 'git-base-diverged',
        message:
          'main e origin/main divergiram (1 à frente, 1 atrás) e o merge delas tem conflito. Concilie os históricos antes de iniciar a tarefa.',
      },
    });
    expect(run(local, 'rev-parse', 'main')).toBe(outgoing);
    expect(run(origin, 'rev-parse', 'main')).toBe(incoming);
  });

  test('[GITEFA-BUS-U38] synchronization preserves changes that conflict with incoming commits', async () => {
    const { local, teammate, adapter } = clones();
    const before = run(local, 'rev-parse', 'main');
    commitTracked(teammate, 'remote change');
    run(teammate, 'push', '-q', 'origin', 'main');
    writeFileSync(join(local, 'tracked.txt'), 'unsaved change');
    const result = await adapter.syncBase(local, 'main');
    expect(!result.ok && result.error.code).toBe('git-base-update-failed');
    expect(run(local, 'rev-parse', 'main')).toBe(before);
    expect(readFileSync(join(local, 'tracked.txt'), 'utf8')).toBe('unsaved change');
  });

  test('[GITEFA-BUS-U41] fetchRef brings the code of a pull request ref of the origin and keeps it under refs/verbo/remote', async () => {
    const { local, teammate, adapter } = clones();
    run(teammate, 'checkout', '-qb', 'ana/busca');
    const head = commitTracked(teammate, 'pull request change');
    run(teammate, 'push', '-q', 'origin', 'HEAD:refs/pull/7/head');
    expect(await adapter.fetchRef(local, 'refs/pull/7/head')).toStrictEqual({
      ok: true,
      value: head,
    });
    expect(run(local, 'rev-parse', 'refs/verbo/remote/pull/7/head')).toBe(head);
    expect(run(local, 'rev-parse', 'main')).not.toBe(head);
    const missing = await adapter.fetchRef(local, 'refs/pull/9/head');
    expect(missing.ok).toBe(false);
    expect(await adapter.fetchRef(local, 'refs/pull/../head')).toStrictEqual({
      ok: false,
      error: { code: 'invalid-ref', message: 'Referência inválida: refs/pull/../head.' },
    });
  });

  test('[GITEFA-BUS-U42] head is the commit the folder is at, and a folder outside a repository fails', async () => {
    const { local, adapter } = clones();
    const made = commitTracked(local, 'local change');
    expect(await adapter.head(local)).toStrictEqual({ ok: true, value: made });
    const loose = await adapter.head(folder());
    expect(loose.ok).toBe(false);
  });

  test('[GITEFA-BUS-U01] the root of a repository is its top folder, even from a subfolder', async () => {
    const dir = repository('Ana');
    mkdirSync(join(dir, 'src', 'app'), { recursive: true });
    expect(
      await new ExecFileAdapter(inheritedEnv(), OPTIONS).root(join(dir, 'src', 'app')),
    ).toStrictEqual({
      ok: true,
      value: dir,
    });
  });

  test('[GITEFA-BUS-U02] a folder outside any repository is refused', async () => {
    const dir = folder();
    expect(await new ExecFileAdapter(inheritedEnv(), OPTIONS).root(dir)).toStrictEqual({
      ok: false,
      error: { code: 'not-a-repository', message: `${dir} não está num repositório git.` },
    });
  });

  test('[GITEFA-BUS-U03] the author is the user.name of the repository', async () => {
    expect(
      await new ExecFileAdapter(inheritedEnv(), OPTIONS).author(repository('Ana Souza')),
    ).toStrictEqual({
      ok: true,
      value: 'Ana Souza',
    });
  });

  test('[GITEFA-BUS-U04] an empty user.name means no author', async () => {
    expect(await new ExecFileAdapter(inheritedEnv(), OPTIONS).author(repository(''))).toStrictEqual(
      {
        ok: true,
        value: null,
      },
    );
  });

  test('[GITEFA-BUS-U05] the branches are the local and the remote-tracking ones, sorted, without origin/HEAD', async () => {
    const dir = committed();
    run(dir, 'branch', 'feature/x');
    run(dir, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    run(dir, 'update-ref', 'refs/remotes/origin/zeta', 'HEAD');
    run(dir, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main');
    expect(await new ExecFileAdapter(inheritedEnv(), OPTIONS).branches(dir)).toStrictEqual({
      ok: true,
      value: ['feature/x', 'main', 'origin/main', 'origin/zeta'],
    });
  });

  test('[GITEFA-BUS-U06] a repository without commits has no branches', async () => {
    expect(
      await new ExecFileAdapter(inheritedEnv(), OPTIONS).branches(repository('Ana')),
    ).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[GITEFA-BUS-U07] the branches of a folder outside any repository fail with what git said last', async () => {
    expect(await new ExecFileAdapter(inheritedEnv(), OPTIONS).branches(folder())).toStrictEqual({
      ok: false,
      error: {
        code: 'git-failed',
        message: 'fatal: not a git repository (or any of the parent directories): .git',
      },
    });
  });

  test('[GITEFA-BUS-U08] the current branch is the one checked out', async () => {
    const dir = committed();
    run(dir, 'switch', '-q', '-c', 'feature/x');
    expect(await new ExecFileAdapter(inheritedEnv(), OPTIONS).current(dir)).toStrictEqual({
      ok: true,
      value: 'feature/x',
    });
  });

  test('[GITEFA-BUS-U09] a repository without commits has no current branch', async () => {
    expect(
      await new ExecFileAdapter(inheritedEnv(), OPTIONS).current(repository('Ana')),
    ).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('[GITEFA-BUS-U10] a detached HEAD has no current branch', async () => {
    const dir = committed();
    run(dir, 'switch', '-q', '--detach');
    expect(await new ExecFileAdapter(inheritedEnv(), OPTIONS).current(dir)).toStrictEqual({
      ok: true,
      value: null,
    });
  });

  test('[GITEFA-BUS-U11] the current branch of a folder outside any repository fails', async () => {
    expect(await new ExecFileAdapter(inheritedEnv(), OPTIONS).current(folder())).toStrictEqual({
      ok: false,
      error: {
        code: 'git-failed',
        message: 'fatal: not a git repository (or any of the parent directories): .git',
      },
    });
  });

  test('[GITEFA-BUS-U12] a worktree without a branch is born with a detached HEAD at the reference', async () => {
    const dir = committed();
    const path = join(folder(), 'sandbox');
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    expect(await adapter.addWorktree(dir, path, { from: 'main', branch: null })).toStrictEqual({
      ok: true,
      value: path,
    });
    expect(await adapter.current(path)).toStrictEqual({ ok: true, value: null });
    expect(run(path, 'rev-parse', 'HEAD')).toBe(run(dir, 'rev-parse', 'main'));
    expect(await adapter.branches(dir)).toStrictEqual({ ok: true, value: ['main'] });
  });

  test('[GITEFA-BUS-U13] a worktree whose branch is the reference checks out that local branch', async () => {
    const dir = committed();
    run(dir, 'branch', 'feature/x');
    const path = join(folder(), 'sandbox');
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    expect(
      await adapter.addWorktree(dir, path, { from: 'feature/x', branch: 'feature/x' }),
    ).toStrictEqual({ ok: true, value: path });
    expect(await adapter.current(path)).toStrictEqual({ ok: true, value: 'feature/x' });
    expect(await adapter.branches(dir)).toStrictEqual({ ok: true, value: ['feature/x', 'main'] });
  });

  test('[GITEFA-BUS-U14] a worktree with another branch creates that branch at the reference', async () => {
    const dir = committed();
    const path = join(folder(), 'sandbox');
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    expect(
      await adapter.addWorktree(dir, path, { from: 'main', branch: 'sandbox/um' }),
    ).toStrictEqual({
      ok: true,
      value: path,
    });
    expect(await adapter.current(path)).toStrictEqual({ ok: true, value: 'sandbox/um' });
    expect(run(dir, 'rev-parse', 'sandbox/um')).toBe(run(dir, 'rev-parse', 'main'));
    expect(await adapter.branches(dir)).toStrictEqual({ ok: true, value: ['main', 'sandbox/um'] });
  });

  test('[GITEFA-BUS-U15] a worktree from a reference that does not exist is not born', async () => {
    const dir = committed();
    const path = join(folder(), 'sandbox');
    expect(
      await new ExecFileAdapter(inheritedEnv(), OPTIONS).addWorktree(dir, path, {
        from: 'nada',
        branch: null,
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'worktree-failed',
        message: 'A worktree não nasceu: fatal: invalid reference: nada',
      },
    });
    expect(existsSync(path)).toBe(false);
  });

  test('[GITEFA-BUS-U16] removing a worktree takes its folder, even with changes, and keeps its branch', async () => {
    const dir = committed();
    const path = join(folder(), 'sandbox');
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    await adapter.addWorktree(dir, path, { from: 'main', branch: 'sandbox/um' });
    writeFileSync(join(path, 'rascunho.md'), 'mudança');
    expect(await adapter.removeWorktree(dir, path)).toStrictEqual({ ok: true, value: path });
    expect(existsSync(path)).toBe(false);
    expect(worktrees(dir)).toStrictEqual([`worktree ${dir}`]);
    expect(await adapter.branches(dir)).toStrictEqual({ ok: true, value: ['main', 'sandbox/um'] });
  });

  test('[GITEFA-BUS-U17] removing a worktree whose folder was already deleted makes git forget it', async () => {
    const dir = committed();
    const path = join(folder(), 'sandbox');
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    await adapter.addWorktree(dir, path, { from: 'main', branch: null });
    rmSync(path, { recursive: true, force: true });
    expect(await adapter.removeWorktree(dir, path)).toStrictEqual({ ok: true, value: path });
    expect(worktrees(dir)).toStrictEqual([`worktree ${dir}`]);
  });

  test('[GITEFA-BUS-U18] removing a worktree from a folder outside any repository fails with what git said', async () => {
    const dir = folder();
    const path = join(dir, 'sandbox');
    expect(
      await new ExecFileAdapter(inheritedEnv(), OPTIONS).removeWorktree(dir, path),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'worktree-failed',
        message:
          'A worktree não saiu: fatal: not a git repository (or any of the parent directories): .git',
      },
    });
  });

  test('[GITEFA-BUS-U19] with the environment of the server, git runs in it (and answers in English)', async () => {
    const dir = repository('Ana Souza');
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    expect(await adapter.author(dir)).toStrictEqual({ ok: true, value: 'Ana Souza' });
    expect(
      await adapter.addWorktree(dir, join(dir, 'copia'), { from: 'nada', branch: null }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'worktree-failed',
        message: 'A worktree não nasceu: fatal: invalid reference: nada',
      },
    });
  });

  test('[GITEFA-BUS-U20] the main root of a linked worktree is the folder of its repository', async () => {
    const dir = committed();
    const path = join(folder(), 'agente');
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    await adapter.addWorktree(dir, path, { from: 'main', branch: null });
    mkdirSync(join(path, 'src'));
    expect(await adapter.main(join(path, 'src'))).toStrictEqual({ ok: true, value: dir });
    expect(await adapter.main(dir)).toStrictEqual({ ok: true, value: dir });
    expect(await adapter.root(path)).toStrictEqual({ ok: true, value: path });
  });

  test('[GITEFA-BUS-U21] the main root of a folder outside any repository fails', async () => {
    expect(await new ExecFileAdapter(inheritedEnv(), OPTIONS).main(folder())).toStrictEqual({
      ok: false,
      error: {
        code: 'git-failed',
        message: 'fatal: not a git repository (or any of the parent directories): .git',
      },
    });
  });

  test('[GITEFA-BUS-U22] a snapshot holds the staged, unstaged and untracked files, not the ignored ones, pinned by its ref', async () => {
    const dir = project();
    writeFileSync(join(dir, 'tracked.txt'), 'v2');
    writeFileSync(join(dir, 'staged.txt'), 'no stage');
    run(dir, 'add', 'staged.txt');
    writeFileSync(join(dir, 'new.txt'), 'novo');
    mkdirSync(join(dir, 'node_modules'));
    writeFileSync(join(dir, 'node_modules', 'dep.js'), 'dependência');
    const snapshot = await new ExecFileAdapter(inheritedEnv(), OPTIONS).snapshot(dir, 'tests/t-1');
    const commit = run(dir, 'rev-parse', 'refs/verbo/tests/t-1');
    const tree = run(dir, 'rev-parse', `${commit}^{tree}`);
    expect(snapshot).toStrictEqual({ ok: true, value: { commit, tree, branch: 'main' } });
    expect(run(dir, 'ls-tree', '--name-only', commit).split('\n')).toStrictEqual([
      '.gitignore',
      'new.txt',
      'staged.txt',
      'tracked.txt',
    ]);
    expect([
      shown(dir, commit, 'tracked.txt'),
      shown(dir, commit, 'staged.txt'),
      shown(dir, commit, 'new.txt'),
    ]).toStrictEqual(['v2', 'no stage', 'novo']);
    expect(run(dir, 'rev-parse', `${commit}^`)).toBe(run(dir, 'rev-parse', 'HEAD'));
  });

  test('[GITEFA-BUS-U23] taking a snapshot leaves the index, the status and the branch of the folder as they were', async () => {
    const dir = project();
    writeFileSync(join(dir, 'tracked.txt'), 'v2');
    writeFileSync(join(dir, 'staged.txt'), 'no stage');
    run(dir, 'add', 'staged.txt');
    writeFileSync(join(dir, 'new.txt'), 'novo');
    const index = run(dir, 'ls-files', '--stage');
    const status = run(dir, 'status', '--porcelain');
    const head = run(dir, 'rev-parse', 'HEAD');
    await new ExecFileAdapter(inheritedEnv(), OPTIONS).snapshot(dir, 'tests/t-1');
    expect(run(dir, 'ls-files', '--stage')).toBe(index);
    expect(run(dir, 'status', '--porcelain')).toBe(status);
    expect(status).toBe('M  staged.txt\n M tracked.txt\n?? new.txt');
    expect(run(dir, 'rev-parse', 'HEAD')).toBe(head);
    expect(run(dir, 'branch', '--show-current')).toBe('main');
  });

  test('[GITEFA-BUS-U24] a snapshot of a detached HEAD has no branch, and one of a repository without commits fails', async () => {
    const dir = project();
    run(dir, 'switch', '-q', '--detach');
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    const snapshot = await adapter.snapshot(dir, 'tests/t-2');
    expect(snapshot).toStrictEqual({
      ok: true,
      value: {
        commit: run(dir, 'rev-parse', 'refs/verbo/tests/t-2'),
        tree: run(dir, 'rev-parse', 'HEAD^{tree}'),
        branch: null,
      },
    });
    expect(await adapter.snapshot(repository('Ana'), 'tests/t-3')).toStrictEqual({
      ok: false,
      error: { code: 'git-failed', message: 'fatal: Needed a single revision' },
    });
  });

  test('[GITEFA-BUS-U25] releasing a snapshot deletes its ref and keeps the others', async () => {
    const dir = project();
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    await adapter.snapshot(dir, 'tests/t-1');
    await adapter.snapshot(dir, 'tests/t-2');
    expect(await adapter.release(dir, 'tests/t-1')).toStrictEqual({ ok: true, value: 'tests/t-1' });
    expect(run(dir, 'for-each-ref', '--format=%(refname)', 'refs/verbo')).toBe(
      'refs/verbo/tests/t-2',
    );
  });

  test('[GITEFA-BUS-U39] two snapshots of the same code share the tree, and an uncommitted change gives another', async () => {
    const dir = project();
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    writeFileSync(join(dir, 'new.txt'), 'novo');
    const first = await adapter.snapshot(dir, 'tests/t-1');
    const second = await adapter.snapshot(dir, 'tests/t-2');
    writeFileSync(join(dir, 'new.txt'), 'outro');
    const third = await adapter.snapshot(dir, 'tests/t-3');
    const taken = (ref: string) => ({
      ok: true,
      value: {
        commit: run(dir, 'rev-parse', `refs/verbo/tests/${ref}`),
        tree: run(dir, 'rev-parse', `refs/verbo/tests/${ref}^{tree}`),
        branch: 'main',
      },
    });
    expect([first, second, third]).toStrictEqual([taken('t-1'), taken('t-2'), taken('t-3')]);
    expect(taken('t-2').value.tree).toBe(taken('t-1').value.tree);
    expect(taken('t-3').value.tree).not.toBe(taken('t-1').value.tree);
  });

  test('[GITEFA-BUS-U26] the tree is the hash of the code in the commit: it changes with any file and not with the commit alone', async () => {
    const dir = project();
    writeFileSync(join(dir, 'pnpm-lock.yaml'), 'lock: 1');
    run(dir, 'add', '-A');
    run(dir, 'commit', '-q', '-m', 'lock');
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    const before = run(dir, 'rev-parse', 'HEAD^{tree}');
    expect(await adapter.tree(dir)).toStrictEqual({ ok: true, value: before });
    run(dir, 'commit', '-q', '--allow-empty', '-m', 'mesmo código');
    expect(await adapter.tree(dir)).toStrictEqual({ ok: true, value: before });
    mkdirSync(join(dir, 'schema'));
    writeFileSync(join(dir, 'schema', 'model.prisma'), 'model A {}');
    run(dir, 'add', '-A');
    run(dir, 'commit', '-q', '-m', 'schema');
    const after = run(dir, 'rev-parse', 'HEAD^{tree}');
    expect(await adapter.tree(dir)).toStrictEqual({ ok: true, value: after });
    expect(after === before).toBe(false);
  });

  test('[GITEFA-BUS-U27] checkout moves a detached worktree to the commit and cleans the untracked files, keeping the ignored ones', async () => {
    const dir = project();
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    const path = join(folder(), 'vaga');
    await adapter.addWorktree(dir, path, { from: 'main', branch: null });
    writeFileSync(join(dir, 'tracked.txt'), 'v2');
    const snapshot = await adapter.snapshot(dir, 'tests/t-1');
    const commit = run(dir, 'rev-parse', 'refs/verbo/tests/t-1');
    writeFileSync(join(path, 'staged.txt'), 'sujo');
    writeFileSync(join(path, 'lixo.txt'), 'de antes');
    mkdirSync(join(path, 'node_modules'));
    writeFileSync(join(path, 'node_modules', 'dep.js'), 'dependência');
    expect(snapshot.ok).toBe(true);
    expect(await adapter.checkout(path, commit)).toStrictEqual({ ok: true, value: commit });
    expect(run(path, 'rev-parse', 'HEAD')).toBe(commit);
    expect(await adapter.current(path)).toStrictEqual({ ok: true, value: null });
    expect(run(path, 'status', '--porcelain')).toBe('');
    expect(existsSync(join(path, 'lixo.txt'))).toBe(false);
    expect(existsSync(join(path, 'node_modules', 'dep.js'))).toBe(true);
    expect(run(path, 'show', 'HEAD:tracked.txt')).toBe('v2');
  });

  test('[GITEFA-BUS-U28] checkout to a commit that does not exist fails with what git said', async () => {
    const dir = project();
    expect(await new ExecFileAdapter(inheritedEnv(), OPTIONS).checkout(dir, 'nada')).toStrictEqual({
      ok: false,
      error: {
        code: 'git-failed',
        message: "fatal: git checkout: --detach does not take a path argument 'nada'",
      },
    });
  });

  test('[GITEFA-BUS-U29] a snapshot needs no git identity on the machine and never signs', async () => {
    const dir = committed();
    const home = folder();
    writeFileSync(
      join(home, '.gitconfig'),
      '[commit]\n\tgpgSign = true\n[gpg]\n\tprogram = false\n',
    );
    writeFileSync(join(dir, 'novo.txt'), 'novo');
    const env = { ...inheritedEnv(), HOME: home, XDG_CONFIG_HOME: home, GIT_CONFIG_NOSYSTEM: '1' };
    const snapshot = await new ExecFileAdapter(env, OPTIONS).snapshot(dir, 'tests/t-9');
    const commit = run(dir, 'rev-parse', 'refs/verbo/tests/t-9');
    const tree = run(dir, 'rev-parse', `${commit}^{tree}`);
    expect(snapshot).toStrictEqual({ ok: true, value: { commit, tree, branch: 'main' } });
    expect(run(dir, 'log', '-1', '--format=%an <%ae>', commit)).toBe(
      'Verbo ADE <verbo-ade@localhost>',
    );
  });

  test('[GITEFA-BUS-U30] rename renames the branch the worktree is on, without leaving it', async () => {
    const dir = project();
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    const path = join(folder(), 'tarefa');
    await adapter.addWorktree(dir, path, { from: 'main', branch: 'verbo/busca-t1' });
    expect(await adapter.rename(path, 'search-by-zip-code')).toStrictEqual({
      ok: true,
      value: 'search-by-zip-code',
    });
    expect(await adapter.current(path)).toStrictEqual({ ok: true, value: 'search-by-zip-code' });
    expect(run(dir, 'branch', '--list', 'verbo/busca-t1')).toBe('');
  });

  test('[GITEFA-BUS-U31] rename to a branch that already exists fails with what git said', async () => {
    const dir = project();
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    const path = join(folder(), 'tarefa');
    await adapter.addWorktree(dir, path, { from: 'main', branch: 'verbo/busca-t1' });
    expect(await adapter.rename(path, 'main')).toStrictEqual({
      ok: false,
      error: { code: 'git-failed', message: "fatal: a branch named 'main' already exists" },
    });
    expect(await adapter.current(path)).toStrictEqual({ ok: true, value: 'verbo/busca-t1' });
  });

  test('[GITEFA-BUS-U32] unsaved counts the files without commit and the commits no remote has, not those of the base', async () => {
    const repo = project();
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    const path = join(folder(), 'busca');
    run(repo, 'worktree', 'add', '-q', '-b', 'busca', path, 'main');
    expect(await adapter.unsaved(path, 'main')).toStrictEqual({
      ok: true,
      value: { changed: 0, unpushed: 0 },
    });
    writeFileSync(join(path, 'tracked.txt'), 'v2');
    writeFileSync(join(path, 'novo.txt'), 'v1');
    mkdirSync(join(path, 'node_modules'));
    writeFileSync(join(path, 'node_modules/dep.js'), '');
    expect(await adapter.unsaved(path, 'main')).toStrictEqual({
      ok: true,
      value: { changed: 2, unpushed: 0 },
    });
    run(path, 'add', '-A');
    run(path, 'commit', '-q', '-m', 'busca');
    expect(await adapter.unsaved(path, 'main')).toStrictEqual({
      ok: true,
      value: { changed: 0, unpushed: 1 },
    });
    run(repo, 'update-ref', 'refs/remotes/origin/busca', 'busca');
    expect(await adapter.unsaved(path, 'main')).toStrictEqual({
      ok: true,
      value: { changed: 0, unpushed: 0 },
    });
  });

  test('[GITEFA-BUS-U33] without a base (or with one gone) every commit no remote has counts; a folder already gone has nothing', async () => {
    const repo = project();
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    const all = { ok: true, value: { changed: 0, unpushed: 1 } } as const;
    expect(await adapter.unsaved(repo, null)).toStrictEqual(all);
    expect(await adapter.unsaved(repo, 'sumiu')).toStrictEqual(all);
    expect(await adapter.unsaved(join(repo, 'nada'), 'main')).toStrictEqual({
      ok: true,
      value: { changed: 0, unpushed: 0 },
    });
  });

  test('[GITEFA-BUS-U40] a git that does not answer is stopped at the deadline and fails with git-timeout', async () => {
    const dir = project();
    // O fsmonitor dado faz o `git status` esperar 5 s (sem segurar a saída do git): sem o prazo, ele
    // responderia depois disso, com sucesso.
    const env = {
      ...inheritedEnv(),
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: 'core.fsmonitor',
      GIT_CONFIG_VALUE_0: 'sleep 5 >/dev/null 2>&1; :',
    };
    const unsaved = await new ExecFileAdapter(env, { timeoutMs: 300 }).unsaved(dir, null);
    expect(unsaved).toStrictEqual({
      ok: false,
      error: { code: 'git-timeout', message: 'O git não respondeu em 0.3 s: git status' },
    });
  });

  test('[GITEFA-BUS-U44] commit takes only the given paths (new, changed and gone files) and leaves the rest of the index staged', async () => {
    const dir = project();
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    mkdirSync(join(dir, '.verbo/metrics/runs'), { recursive: true });
    writeFileSync(join(dir, '.verbo/metrics/runs/a.json'), '{}');
    writeFileSync(join(dir, 'staged.txt'), 'staged change');
    run(dir, 'add', 'staged.txt');
    writeFileSync(join(dir, 'tracked.txt'), 'unsaved change');
    const first = await adapter.commit(dir, ['.verbo/metrics'], 'métricas');
    expect(first).toStrictEqual({ ok: true, value: run(dir, 'rev-parse', 'HEAD') });
    expect(run(dir, 'show', '--name-only', '--format=%s', 'HEAD')).toBe(
      'métricas\n\n.verbo/metrics/runs/a.json',
    );
    expect(run(dir, 'status', '--porcelain')).toBe('M  staged.txt\n M tracked.txt');
    rmSync(join(dir, '.verbo/metrics/runs/a.json'));
    writeFileSync(join(dir, '.verbo/metrics/runs/b.json'), '{}');
    expect((await adapter.commit(dir, ['.verbo/metrics'], 'métricas')).ok).toBe(true);
    expect(run(dir, 'ls-files', '.verbo')).toBe('.verbo/metrics/runs/b.json');
    expect(run(dir, 'status', '--porcelain')).toBe('M  staged.txt\n M tracked.txt');
  });

  test('[GITEFA-BUS-U45] commit without a change in the paths (missing or ignored ones too) makes no commit', async () => {
    const dir = project();
    const adapter = new ExecFileAdapter(inheritedEnv(), OPTIONS);
    const head = run(dir, 'rev-parse', 'HEAD');
    expect(await adapter.commit(dir, ['.verbo/metrics'], 'métricas')).toStrictEqual({
      ok: true,
      value: null,
    });
    mkdirSync(join(dir, 'node_modules/.verbo'), { recursive: true });
    writeFileSync(join(dir, 'node_modules/.verbo/a.json'), '{}');
    expect(await adapter.commit(dir, ['node_modules'], 'métricas')).toStrictEqual({
      ok: true,
      value: null,
    });
    expect(run(dir, 'rev-parse', 'HEAD')).toBe(head);
  });

  test('[GITEFA-BUS-U46] the origin is the address of the remote origin, and a repository without one has none', async () => {
    const { local, origin, adapter } = clones();
    expect(await adapter.origin(join(local))).toStrictEqual({ ok: true, value: origin });
    const alone = repository('sozinho');
    expect(await adapter.origin(alone)).toStrictEqual({ ok: true, value: null });
  });
});
