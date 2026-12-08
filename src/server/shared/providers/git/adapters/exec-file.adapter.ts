import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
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
const exec = promisify(execFile);
const REMOTE_TIMEOUT_MS = 30_000;
/** O tanto de saída que um comando pode escrever (a lista de um repositório grande cabe folgada). */
const MAX_BUFFER = 64 * 1024 * 1024;
/**
 * Quanto se espera, depois do prazo, o git parado fechar a saída: um processo que ele abriu (um
 * hook, um fsmonitor) pode segurá-la aberta, e a resposta não espera por ele.
 */
const CLOSE_GRACE_MS = 1_000;
const FETCH = [
  'fetch',
  '--no-tags',
  '--no-prune',
  '--no-recurse-submodules',
  '--no-write-fetch-head',
];

interface BaseRefs {
  readonly branch: string;
  readonly local: string;
  readonly tracking: string;
}

interface BaseCommits {
  readonly local: string;
  readonly origin: string;
}

/** Como um git local roda: o ambiente e o prazo dele. */
interface Run {
  readonly env: Env;
  readonly timeoutMs: number;
}

/** O git que passou do prazo (parado por ele). */
function expired(args: readonly string[], timeoutMs: number): Result<never, AppError> {
  return fail({
    code: 'git-timeout',
    message: `O git não respondeu em ${String(timeoutMs / 1000)} s: git ${args[0] ?? ''}`,
  });
}

/** O erro de um git que saiu com falha, que foi parado no prazo ou que nem começou. */
function failed(
  error: unknown,
  args: readonly string[],
  timeoutMs: number,
): Result<never, AppError> {
  const { code, killed } = error as { code?: unknown; killed?: unknown };
  if (typeof code === 'number' || code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER')
    return fail({ code: 'git-failed', message: saidBy(error) });
  if (killed === true) return expired(args, timeoutMs);
  return fail({ code: 'git-missing', message: saidBy(error) });
}

/**
 * O que o git escreveu, sem a quebra de linha do fim; o erro quando ele sai com falha ou passa do
 * prazo (aí ele é parado).
 */
async function git(
  folder: string,
  args: readonly string[],
  { env, timeoutMs }: Run,
): Promise<Result<string, AppError>> {
  const run = exec('git', ['-C', folder, ...args], {
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: MAX_BUFFER,
    // As mensagens do git em inglês, em qualquer máquina: o adapter lê algumas delas.
    env: { ...env, LC_ALL: 'C', LANGUAGE: '' },
  }).then(
    ({ stdout }) => ok(stdout.trim()),
    (error: unknown) => failed(error, args, timeoutMs),
  );
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<Result<string, AppError>>((resolve) => {
    timer = setTimeout(() => {
      resolve(expired(args, timeoutMs));
    }, timeoutMs + CLOSE_GRACE_MS);
  });
  try {
    return await Promise.race([run, late]);
  } finally {
    clearTimeout(timer);
  }
}

async function remoteGit(
  folder: string,
  args: readonly string[],
  env: Env,
): Promise<Result<string, AppError>> {
  try {
    const { stdout } = await exec('git', ['-C', folder, ...args], {
      encoding: 'utf8',
      timeout: REMOTE_TIMEOUT_MS,
      env: { ...env, LC_ALL: 'C', LANGUAGE: '', GIT_TERMINAL_PROMPT: '0' },
    });
    return ok(stdout.trim());
  } catch (error) {
    const timedOut = (error as { killed?: unknown }).killed === true;
    const details = saidBy(error).replace(/(https?:\/\/)[^/\s'"]+@/gi, '$1');
    return fail({
      code: 'git-base-sync-failed',
      message: timedOut
        ? 'O origin não respondeu a tempo.'
        : `Falha ao sincronizar com o origin. ${details}`,
    });
  }
}

/**
 * O git da máquina, chamado pelo `execFile` assíncrono (sem shell, sem parar o servidor), com o
 * ambiente dado (o do servidor) em inglês. Um comando local que passa de `timeoutMs` é parado e vira
 * `git-timeout`; os que falam com o origin têm o próprio prazo, o da rede.
 */
export class ExecFileAdapter extends GitProvider {
  constructor(
    private readonly env: Env,
    private readonly options: { readonly timeoutMs: number },
  ) {
    super();
  }

  /** O git local na pasta, com o ambiente do adapter (ou o dado) e o prazo dele. */
  private run(folder: string, args: readonly string[], env: Env = this.env) {
    return git(folder, args, { env, timeoutMs: this.options.timeoutMs });
  }

  override async root(folder: string): Promise<Result<string, AppError>> {
    const top = await this.run(folder, ['rev-parse', '--show-toplevel']);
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

  override async origin(folder: string): Promise<Result<string | null, AppError>> {
    const url = await this.run(folder, ['remote', 'get-url', 'origin']);
    if (url.ok) return ok(url.value === '' ? null : url.value);
    return url.error.code === 'git-failed' ? ok(null) : url;
  }

  override async author(folder: string): Promise<Result<string | null, AppError>> {
    const name = await this.run(folder, ['config', 'user.name']);
    if (name.ok) return ok(name.value === '' ? null : name.value);
    return name.error.code === 'git-failed' ? ok(null) : name;
  }

  override async branches(folder: string): Promise<Result<readonly string[], AppError>> {
    const refs = await this.run(folder, [
      'for-each-ref',
      '--format=%(refname)',
      'refs/heads',
      'refs/remotes',
    ]);
    if (!refs.ok) return refs;
    const names = refs.value
      .split('\n')
      .filter((ref) => ref !== '' && !ref.endsWith('/HEAD'))
      .map((ref) => ref.replace(/^refs\/(?:heads|remotes)\//, ''));
    return ok([...new Set(names)].toSorted());
  }

  override async current(folder: string): Promise<Result<string | null, AppError>> {
    const branch = await this.run(folder, ['branch', '--show-current']);
    if (!branch.ok) return branch;
    if (branch.value === '') return ok(null);
    const born = await this.run(folder, ['rev-parse', '--verify', '--quiet', 'HEAD']);
    return ok(born.ok ? branch.value : null);
  }

  override async syncBase(folder: string, base: string): Promise<Result<string | null, AppError>> {
    const configured = await this.run(folder, ['remote']);
    if (!configured.ok) return configured;
    if (configured.value === '') return ok(null);
    if (!configured.value.split('\n').includes('origin'))
      return fail({
        code: 'git-no-origin',
        message: 'Configure o remote origin para sincronizar a branch base.',
      });
    const branch = base.replace(/^origin\//, '');
    const refs = {
      branch,
      local: `refs/heads/${branch}`,
      tracking: `refs/remotes/origin/${branch}`,
    };
    const valid = await this.run(folder, ['check-ref-format', refs.local]);
    if (!valid.ok) return valid;
    const upstream = await this.fetchBase(folder, refs);
    if (!upstream.ok) return upstream;
    const local = await this.run(folder, ['rev-parse', '--verify', '--quiet', refs.local]);
    if (!local.ok) return base.startsWith('origin/') ? upstream : local;
    return this.alignBase(folder, refs, { local: local.value, origin: upstream.value });
  }

  override async fetchRef(folder: string, ref: string): Promise<Result<string, AppError>> {
    const local = `refs/verbo/remote/${ref.replace(/^refs\//, '')}`;
    const valid = await this.run(folder, ['check-ref-format', local]);
    if (!valid.ok) return fail({ code: 'invalid-ref', message: `Referência inválida: ${ref}.` });
    const fetched = await remoteGit(folder, [...FETCH, 'origin', `+${ref}:${local}`], this.env);
    return fetched.ok ? await this.run(folder, ['rev-parse', '--verify', local]) : fetched;
  }

  private async fetchBase(folder: string, refs: BaseRefs): Promise<Result<string, AppError>> {
    const fetched = await remoteGit(
      folder,
      [...FETCH, 'origin', `+${refs.local}:${refs.tracking}`],
      this.env,
    );
    return fetched.ok ? await this.run(folder, ['rev-parse', '--verify', refs.tracking]) : fetched;
  }

  private async alignBase(
    folder: string,
    refs: BaseRefs,
    commits: BaseCommits,
  ): Promise<Result<string, AppError>> {
    const compared = await this.run(folder, [
      'rev-list',
      '--left-right',
      '--count',
      `${commits.local}...${commits.origin}`,
    ]);
    if (!compared.ok) return compared;
    const [ahead = 0, behind = 0] = compared.value.split(/\s+/).map(Number);
    if (ahead > 0 && behind > 0)
      return await this.reconcile(
        folder,
        refs,
        commits,
        `${String(ahead)} à frente, ${String(behind)} atrás`,
      );
    if (ahead > 0) return await this.pushBase(folder, refs, commits.local);
    if (behind === 0) return ok(commits.origin);
    const updated = await this.fastForward(folder, refs, commits.origin);
    return updated.ok ? ok(commits.origin) : updated;
  }

  /**
   * A base local e a do origin divergiram: como um `git pull`, um commit de merge das duas pontas,
   * montado sem tocar em nenhuma pasta (`merge-tree`); a base avança até ele como num fast-forward (a
   * pasta que a tem não perde o que não foi commitado) e vai para o origin. Com conflito, nada muda.
   */
  private async reconcile(
    folder: string,
    refs: BaseRefs,
    commits: BaseCommits,
    counts: string,
  ): Promise<Result<string, AppError>> {
    const tree = await this.run(folder, [
      'merge-tree',
      '--write-tree',
      commits.local,
      commits.origin,
    ]);
    if (!tree.ok)
      return fail({
        code: 'git-base-diverged',
        message: `${refs.branch} e origin/${refs.branch} divergiram (${counts}) e o merge delas tem conflito. Concilie os históricos antes de iniciar a tarefa.`,
      });
    const merged = await this.run(folder, [
      'commit-tree',
      tree.value.split('\n')[0] ?? '',
      '-p',
      commits.local,
      '-p',
      commits.origin,
      '-m',
      `Merge remote-tracking branch 'origin/${refs.branch}' into ${refs.branch}`,
    ]);
    if (!merged.ok) return merged;
    const moved = await this.fastForward(folder, refs, merged.value);
    return moved.ok ? await this.pushBase(folder, refs, merged.value) : moved;
  }

  private async pushBase(
    folder: string,
    refs: BaseRefs,
    commit: string,
  ): Promise<Result<string, AppError>> {
    const pushed = await remoteGit(
      folder,
      [
        'push',
        '--no-force',
        '--no-follow-tags',
        '--recurse-submodules=no',
        'origin',
        `${commit}:${refs.local}`,
      ],
      this.env,
    );
    if (!pushed.ok) return pushed;
    const upstream = await this.fetchBase(folder, refs);
    if (!upstream.ok || upstream.value === commit) return upstream;
    return fail({
      code: 'git-base-moved',
      message: `origin/${refs.branch} mudou durante a sincronização. Tente iniciar a tarefa de novo.`,
    });
  }

  private async fastForward(
    folder: string,
    refs: BaseRefs,
    commit: string,
  ): Promise<Result<string, AppError>> {
    const listed = await this.run(folder, ['worktree', 'list', '--porcelain', '-z']);
    if (!listed.ok) return listed;
    const worktree = listed.value
      .split('\0\0')
      .map((entry) => entry.split('\0'))
      .find((entry) => entry.includes(`branch ${refs.local}`));
    const path = worktree?.[0]?.slice('worktree '.length);
    const updated =
      path === undefined
        ? await this.run(folder, [...FETCH, '.', `${commit}:${refs.local}`])
        : await this.run(path, [
            'merge',
            '--ff-only',
            '--no-autostash',
            '--no-overwrite-ignore',
            commit,
          ]);
    return updated.ok
      ? updated
      : fail({
          code: 'git-base-update-failed',
          message: `Não foi possível atualizar a branch ${refs.branch}. ${updated.error.message}`,
        });
  }

  override async addWorktree(
    folder: string,
    path: string,
    checkout: Checkout,
  ): Promise<Result<string, AppError>> {
    const args = worktreeArgs(path, checkout);
    const added = await this.run(folder, args);
    return added.ok
      ? ok(path)
      : fail({ code: 'worktree-failed', message: `A worktree não nasceu: ${added.error.message}` });
  }

  override async removeWorktree(folder: string, path: string): Promise<Result<string, AppError>> {
    const removed = await this.run(folder, ['worktree', 'remove', '--force', path]);
    if (removed.ok) return ok(path);
    // A pasta já tinha sumido: basta o git esquecer a worktree.
    await this.run(folder, ['worktree', 'prune']);
    const listed = await this.run(folder, ['worktree', 'list', '--porcelain']);
    return listed.ok && !listed.value.split('\n').includes(`worktree ${path}`)
      ? ok(path)
      : fail({ code: 'worktree-failed', message: `A worktree não saiu: ${removed.error.message}` });
  }

  override async main(folder: string): Promise<Result<string, AppError>> {
    const common = await this.run(folder, [
      'rev-parse',
      '--path-format=absolute',
      '--git-common-dir',
    ]);
    if (!common.ok) return common;
    return ok(common.value.replace(/[\\/]\.git$/, ''));
  }

  override async snapshot(folder: string, ref: string): Promise<Result<Snapshot, AppError>> {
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
      const head = await this.run(folder, ['rev-parse', '--verify', 'HEAD'], env);
      if (!head.ok) return head;
      const read = await this.run(folder, ['read-tree', 'HEAD'], env);
      if (!read.ok) return read;
      const added = await this.run(folder, ['add', '-A'], env);
      if (!added.ok) return added;
      const tree = await this.run(folder, ['write-tree'], env);
      if (!tree.ok) return tree;
      const commit = await this.run(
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
      const pinned = await this.run(folder, ['update-ref', `refs/verbo/${ref}`, commit.value]);
      if (!pinned.ok) return pinned;
      const branch = await this.current(folder);
      return ok({
        commit: commit.value,
        tree: tree.value,
        branch: branch.ok ? branch.value : null,
      });
    } finally {
      await rm(index, { force: true });
    }
  }

  override async release(folder: string, ref: string): Promise<Result<string, AppError>> {
    const deleted = await this.run(folder, ['update-ref', '-d', `refs/verbo/${ref}`]);
    return deleted.ok ? ok(ref) : deleted;
  }

  override async tree(path: string): Promise<Result<string, AppError>> {
    return await this.run(path, ['rev-parse', '--verify', 'HEAD^{tree}']);
  }

  override async head(path: string): Promise<Result<string, AppError>> {
    return await this.run(path, ['rev-parse', '--verify', 'HEAD']);
  }

  override async checkout(path: string, commit: string): Promise<Result<string, AppError>> {
    const moved = await this.run(path, ['checkout', '--detach', '--force', commit]);
    if (!moved.ok) return moved;
    const cleaned = await this.run(path, ['clean', '-fdq']);
    return cleaned.ok ? ok(commit) : cleaned;
  }

  override async unsaved(path: string, base: string | null): Promise<Result<Unsaved, AppError>> {
    if (!existsSync(path)) return ok({ changed: 0, unpushed: 0 });
    const status = await this.run(path, ['status', '--porcelain', '--untracked-files=all']);
    if (!status.ok) return status;
    // Uma base que já não existe não desconta nada.
    const known =
      base !== null && (await this.run(path, ['rev-parse', '--verify', '--quiet', base])).ok;
    const merged = known ? [base] : [];
    const count = await this.run(path, [
      'rev-list',
      '--count',
      'HEAD',
      '--not',
      '--remotes',
      ...merged,
    ]);
    if (!count.ok) return count;
    const changed = status.value === '' ? 0 : status.value.split('\n').length;
    return ok({ changed, unpushed: Number(count.value) });
  }

  override async rename(path: string, name: string): Promise<Result<string, AppError>> {
    const renamed = await this.run(path, ['branch', '-m', name]);
    return renamed.ok ? ok(name) : renamed;
  }

  override async commit(
    folder: string,
    paths: readonly string[],
    message: string,
  ): Promise<Result<string | null, AppError>> {
    // Sem mudança nos caminhos (nem nos que ainda não existem), nada a commitar.
    const status = await this.run(folder, [
      'status',
      '--porcelain',
      '--untracked-files=all',
      '--',
      ...paths,
    ]);
    if (!status.ok) return status;
    if (status.value === '') return ok(null);
    const added = await this.run(folder, ['add', '--all', '--', ...paths]);
    if (!added.ok) return added;
    // `--only`: o commit leva só estes caminhos; o resto do que está no stage continua lá.
    const committed = await this.run(folder, [
      'commit',
      '--quiet',
      '--no-verify',
      '--only',
      '-m',
      message,
      '--',
      ...paths,
    ]);
    if (!committed.ok) return committed;
    return await this.head(folder);
  }
}

/** O `git worktree add` de cada jeito de nascer: solta, na própria branch ou numa branch nova. */
function worktreeArgs(path: string, { from, branch }: Checkout): string[] {
  if (branch === null) return ['worktree', 'add', '--detach', path, from];
  if (branch === from) return ['worktree', 'add', path, from];
  return ['worktree', 'add', '-b', branch, path, from];
}
