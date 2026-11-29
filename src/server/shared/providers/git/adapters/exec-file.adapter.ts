import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { GitProvider, type Checkout, type Snapshot, type Unsaved } from '../git.provider';

/** O que o git disse por último quando falhou (a linha `fatal: …`), sem o comando repetido. */
function saidBy(error: unknown): string {
  const stderr = (error as { stderr?: unknown }).stderr;
  const said = typeof stderr === 'string' ? stderr.trim() : '';
  if (said !== '') return said.slice(said.lastIndexOf('\n') + 1);
  return error instanceof Error ? error.message : String(error);
}

/** O ambiente de um processo filho (sem um, o do próprio processo). */
type Env = Readonly<Record<string, string | undefined>>;

/** O que o git escreveu, sem a quebra de linha do fim; o erro quando ele sai com falha. */
function git(folder: string, args: readonly string[], env: Env): Result<string, AppError> {
  try {
    const out = execFileSync('git', ['-C', folder, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      // As mensagens do git em inglês, em qualquer máquina: o adapter lê algumas delas.
      env: { ...env, LC_ALL: 'C', LANGUAGE: '' },
    });
    return ok(out.trim());
  } catch (error) {
    const status = (error as { status?: unknown }).status;
    return fail({
      code: typeof status === 'number' ? 'git-failed' : 'git-missing',
      message: saidBy(error),
    });
  }
}

/**
 * O git da máquina, chamado pelo `execFileSync` (sem shell), com o ambiente dado (o do servidor) em
 * inglês.
 */
export class ExecFileAdapter extends GitProvider {
  constructor(private readonly env: Env) {
    super();
  }

  override root(folder: string): Result<string, AppError> {
    const top = git(folder, ['rev-parse', '--show-toplevel'], this.env);
    if (top.ok && top.value !== '') return top;
    if (!top.ok && top.error.code === 'git-missing')
      return fail({
        code: 'git-missing',
        message: `O git não está instalado: ${top.error.message}`,
      });
    return fail({
      code: 'not-a-repository',
      message: `${folder} não está num repositório git.`,
    });
  }

  override author(folder: string): Result<string | null, AppError> {
    const name = git(folder, ['config', 'user.name'], this.env);
    if (name.ok) return ok(name.value === '' ? null : name.value);
    return name.error.code === 'git-failed' ? ok(null) : name;
  }

  override branches(folder: string): Result<readonly string[], AppError> {
    const refs = git(
      folder,
      ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes'],
      this.env,
    );
    if (!refs.ok) return refs;
    const names = refs.value
      .split('\n')
      .filter((ref) => ref !== '' && !ref.endsWith('/HEAD'))
      .map((ref) => ref.replace(/^refs\/(?:heads|remotes)\//, ''));
    return ok([...new Set(names)].toSorted());
  }

  override current(folder: string): Result<string | null, AppError> {
    const branch = git(folder, ['branch', '--show-current'], this.env);
    if (!branch.ok) return branch;
    if (branch.value === '') return ok(null);
    const born = git(folder, ['rev-parse', '--verify', '--quiet', 'HEAD'], this.env);
    return ok(born.ok ? branch.value : null);
  }

  override addWorktree(folder: string, path: string, checkout: Checkout): Result<string, AppError> {
    const args = worktreeArgs(path, checkout);
    const added = git(folder, args, this.env);
    return added.ok
      ? ok(path)
      : fail({ code: 'worktree-failed', message: `A worktree não nasceu: ${added.error.message}` });
  }

  override removeWorktree(folder: string, path: string): Result<string, AppError> {
    const removed = git(folder, ['worktree', 'remove', '--force', path], this.env);
    if (removed.ok) return ok(path);
    // A pasta já tinha sumido: basta o git esquecer a worktree.
    git(folder, ['worktree', 'prune'], this.env);
    const listed = git(folder, ['worktree', 'list', '--porcelain'], this.env);
    return listed.ok && !listed.value.split('\n').includes(`worktree ${path}`)
      ? ok(path)
      : fail({ code: 'worktree-failed', message: `A worktree não saiu: ${removed.error.message}` });
  }

  override main(folder: string): Result<string, AppError> {
    const common = git(
      folder,
      ['rev-parse', '--path-format=absolute', '--git-common-dir'],
      this.env,
    );
    if (!common.ok) return common;
    return ok(common.value.replace(/[\\/]\.git$/, ''));
  }

  override snapshot(folder: string, ref: string): Result<Snapshot, AppError> {
    // Um índice só da foto: o da pasta fica como está.
    const index = join(tmpdir(), `verbo-snapshot-${randomUUID()}`);
    // A foto é do app: não depende de quem é a pessoa no git nem de assinar commits.
    const env = {
      ...this.env,
      GIT_INDEX_FILE: index,
      GIT_AUTHOR_NAME: 'Verbo ADE',
      GIT_AUTHOR_EMAIL: 'verbo-ade@localhost',
      GIT_COMMITTER_NAME: 'Verbo ADE',
      GIT_COMMITTER_EMAIL: 'verbo-ade@localhost',
    };
    try {
      const head = git(folder, ['rev-parse', '--verify', 'HEAD'], env);
      if (!head.ok) return head;
      const steps = [git(folder, ['read-tree', 'HEAD'], env), git(folder, ['add', '-A'], env)].find(
        (step) => !step.ok,
      );
      if (steps && !steps.ok) return steps;
      const tree = git(folder, ['write-tree'], env);
      if (!tree.ok) return tree;
      const commit = git(
        folder,
        [
          'commit-tree',
          '--no-gpg-sign',
          tree.value,
          '-p',
          head.value,
          '-m',
          'verbo: foto para os testes',
        ],
        env,
      );
      if (!commit.ok) return commit;
      const pinned = git(folder, ['update-ref', `refs/verbo/${ref}`, commit.value], this.env);
      if (!pinned.ok) return pinned;
      const branch = this.current(folder);
      return ok({ commit: commit.value, branch: branch.ok ? branch.value : null });
    } finally {
      rmSync(index, { force: true });
    }
  }

  override release(folder: string, ref: string): Result<string, AppError> {
    const deleted = git(folder, ['update-ref', '-d', `refs/verbo/${ref}`], this.env);
    return deleted.ok ? ok(ref) : deleted;
  }

  override tree(path: string): Result<string, AppError> {
    return git(path, ['rev-parse', '--verify', 'HEAD^{tree}'], this.env);
  }

  override checkout(path: string, commit: string): Result<string, AppError> {
    const moved = git(path, ['checkout', '--detach', '--force', commit], this.env);
    if (!moved.ok) return moved;
    const cleaned = git(path, ['clean', '-fdq'], this.env);
    return cleaned.ok ? ok(commit) : cleaned;
  }

  override unsaved(path: string, base: string | null): Result<Unsaved, AppError> {
    if (!existsSync(path)) return ok({ changed: 0, unpushed: 0 });
    const status = git(path, ['status', '--porcelain', '--untracked-files=all'], this.env);
    if (!status.ok) return status;
    // Uma base que já não existe não desconta nada.
    const known =
      base !== null && git(path, ['rev-parse', '--verify', '--quiet', base], this.env).ok;
    const merged = known ? [base] : [];
    const count = git(
      path,
      ['rev-list', '--count', 'HEAD', '--not', '--remotes', ...merged],
      this.env,
    );
    if (!count.ok) return count;
    const changed = status.value === '' ? 0 : status.value.split('\n').length;
    return ok({ changed, unpushed: Number(count.value) });
  }

  override rename(path: string, name: string): Result<string, AppError> {
    const renamed = git(path, ['branch', '-m', name], this.env);
    return renamed.ok ? ok(name) : renamed;
  }
}

/** O `git worktree add` de cada jeito de nascer: solta, na própria branch ou numa branch nova. */
function worktreeArgs(path: string, { from, branch }: Checkout): string[] {
  if (branch === null) return ['worktree', 'add', '--detach', path, from];
  if (branch === from) return ['worktree', 'add', path, from];
  return ['worktree', 'add', '-b', branch, path, from];
}
