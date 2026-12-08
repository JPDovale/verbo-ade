import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { GitProvider, type Checkout, type Snapshot, type Unsaved } from '../git.provider';

/** As branches que o dublê conhece e a em que o repositório está. */
export interface FixedBranches {
  readonly all: readonly string[];
  readonly current: string | null;
}

/**
 * Um git que conhece os repositórios dados (a pasta é a raiz, ou fica dentro dela) e diz sempre o
 * mesmo autor e as mesmas branches; uma pasta fora deles não é um repositório. As worktrees pedidas
 * ficam anotadas (`worktrees`), sem tocar no disco, e cada uma é a raiz de si mesma, do repositório
 * de onde saiu; uma branch nova que já existe é recusada. As
 * fotos são `foto-1`, `foto-2`… (anotadas em `refs`, até serem soltas; a árvore, a de `contents`), e os checkouts também ficam
 * anotados (`checkouts`), como as branches renomeadas (`renames`; um nome que ele conhece é recusado).
 */
export class FixedMock extends GitProvider {
  readonly worktrees: { path: string; checkout: Checkout }[] = [];
  readonly refs: string[] = [];
  readonly checkouts: { path: string; commit: string }[] = [];
  readonly renames: { path: string; name: string }[] = [];
  readonly syncs: { folder: string; base: string }[] = [];
  /** As referências buscadas no origin e o commit que cada uma deu (o da anotação, senão `<ref>@origin`). */
  readonly fetches: { folder: string; ref: string }[] = [];
  readonly remote = new Map<string, string>();
  /** O `origin` de cada repositório (pela raiz; sem anotação, nenhum). */
  readonly origins = new Map<string, string>();
  fetchError: AppError | undefined;
  /** Os commits que as buscas trouxeram (uma worktree pode nascer de um deles). */
  private readonly fetched = new Set<string>();
  syncError: AppError | undefined;
  /** O que cada pasta tem sem commit e sem envio (sem anotação, nada). */
  readonly pending = new Map<string, Unsaved>();
  /** A árvore da foto de cada pasta (sem anotação, uma nova a cada foto, como se o código mudasse). */
  readonly contents = new Map<string, string>();
  /** O commit do HEAD de cada pasta (sem anotação, `head:<pasta>`). */
  readonly heads = new Map<string, string>();
  /**
   * As pastas com mudança a commitar: um commit leva a mudança da pasta (`commit-1`, `commit-2`…,
   * anotados em `commits`); sem mudança, nada (`null`).
   */
  readonly changed = new Set<string>();
  readonly commits: { folder: string; paths: readonly string[]; message: string }[] = [];
  commitError: AppError | undefined;
  /** A base dada em cada pergunta pelo que há sem salvar. */
  readonly bases: (string | null)[] = [];
  private taken = 0;
  /** O repositório de onde cada worktree criada saiu (ela é a raiz de si mesma). */
  private readonly mains = new Map<string, string>();

  constructor(
    private readonly repositories: readonly string[],
    private readonly name: string | null = 'Ana Souza',
    private readonly known: FixedBranches = { all: ['main'], current: 'main' },
  ) {
    super();
  }

  /** A raiz, sem esperar: o dublê responde na hora, e os outros métodos a usam. */
  private rootOf(folder: string): Result<string, AppError> {
    const added = [...this.mains.keys()].find(
      (path) => folder === path || folder.startsWith(`${path}/`),
    );
    if (added !== undefined) return ok(added);
    const found = this.repositories.find(
      (repository) => folder === repository || folder.startsWith(`${repository}/`),
    );
    return found === undefined
      ? fail({ code: 'not-a-repository', message: `${folder} não está num repositório git.` })
      : ok(found);
  }

  override root(folder: string): Promise<Result<string, AppError>> {
    return Promise.resolve(this.rootOf(folder));
  }

  override origin(folder: string): Promise<Result<string | null, AppError>> {
    const root = this.rootOf(folder);
    return Promise.resolve(root.ok ? ok(this.origins.get(root.value) ?? null) : root);
  }

  override author(): Promise<Result<string | null, AppError>> {
    return Promise.resolve(ok(this.name));
  }

  override branches(folder: string): Promise<Result<readonly string[], AppError>> {
    const root = this.rootOf(folder);
    return Promise.resolve(root.ok ? ok(this.known.all) : root);
  }

  /** Uma worktree criada está na branch com que nasceu; o resto, na branch atual conhecida. */
  override current(folder: string): Promise<Result<string | null, AppError>> {
    const added = this.worktrees.find((worktree) => worktree.path === folder);
    if (added !== undefined) return Promise.resolve(ok(added.checkout.branch));
    const root = this.rootOf(folder);
    return Promise.resolve(root.ok ? ok(this.known.current) : root);
  }

  override syncBase(folder: string, base: string): Promise<Result<string | null, AppError>> {
    this.syncs.push({ folder, base });
    return Promise.resolve(this.syncError === undefined ? ok(null) : fail(this.syncError));
  }

  override fetchRef(folder: string, ref: string): Promise<Result<string, AppError>> {
    this.fetches.push({ folder, ref });
    if (this.fetchError !== undefined) return Promise.resolve(fail(this.fetchError));
    const commit = this.remote.get(ref) ?? `${ref}@origin`;
    this.fetched.add(commit);
    return Promise.resolve(ok(commit));
  }

  override addWorktree(
    folder: string,
    path: string,
    checkout: Checkout,
  ): Promise<Result<string, AppError>> {
    const root = this.rootOf(folder);
    if (!root.ok) return Promise.resolve(root);
    if (!this.known.all.includes(checkout.from) && !this.fetched.has(checkout.from))
      return Promise.resolve(
        fail({ code: 'worktree-failed', message: `A worktree não nasceu: ${checkout.from}?` }),
      );
    if (
      checkout.branch !== null &&
      checkout.branch !== checkout.from &&
      this.known.all.includes(checkout.branch)
    )
      return Promise.resolve(
        fail({
          code: 'worktree-failed',
          message: `A worktree não nasceu: a branch ${checkout.branch} já existe.`,
        }),
      );
    this.worktrees.push({ path, checkout });
    this.mains.set(path, root.value);
    return Promise.resolve(ok(path));
  }

  override removeWorktree(_folder: string, path: string): Promise<Result<string, AppError>> {
    const index = this.worktrees.findIndex((worktree) => worktree.path === path);
    if (index >= 0) this.worktrees.splice(index, 1);
    this.mains.delete(path);
    return Promise.resolve(ok(path));
  }

  override main(folder: string): Promise<Result<string, AppError>> {
    const root = this.rootOf(folder);
    return Promise.resolve(root.ok ? ok(this.mains.get(root.value) ?? root.value) : root);
  }

  override snapshot(folder: string, ref: string): Promise<Result<Snapshot, AppError>> {
    const root = this.rootOf(folder);
    if (!root.ok) return Promise.resolve(root);
    this.taken += 1;
    this.refs.push(ref);
    const tree = this.contents.get(folder) ?? `arvore-${String(this.taken)}`;
    return Promise.resolve(
      ok({ commit: `foto-${String(this.taken)}`, tree, branch: this.known.current }),
    );
  }

  override release(_folder: string, ref: string): Promise<Result<string, AppError>> {
    const at = this.refs.indexOf(ref);
    if (at >= 0) this.refs.splice(at, 1);
    return Promise.resolve(ok(ref));
  }

  /** A árvore é a do último commit posto na pasta (`tree:<commit>`); sem checkout, `tree:-`. */
  override tree(path: string): Promise<Result<string, AppError>> {
    const last = this.checkouts.filter((checkout) => checkout.path === path).at(-1);
    return Promise.resolve(ok(`tree:${last?.commit ?? '-'}`));
  }

  override head(path: string): Promise<Result<string, AppError>> {
    return Promise.resolve(ok(this.heads.get(path) ?? `head:${path}`));
  }

  override checkout(path: string, commit: string): Promise<Result<string, AppError>> {
    this.checkouts.push({ path, commit });
    return Promise.resolve(ok(commit));
  }

  override unsaved(path: string, base: string | null): Promise<Result<Unsaved, AppError>> {
    const root = this.rootOf(path);
    const noted = this.pending.get(path);
    this.bases.push(base);
    if (noted !== undefined) return Promise.resolve(ok(noted));
    // Uma worktree criada pelo dublê não fica dentro do repositório, mas é dele.
    const added = this.worktrees.some((worktree) => worktree.path === path);
    return Promise.resolve(root.ok || added ? ok({ changed: 0, unpushed: 0 }) : root);
  }

  override rename(path: string, name: string): Promise<Result<string, AppError>> {
    const root = this.rootOf(path);
    if (!root.ok) return Promise.resolve(root);
    if (this.known.all.includes(name))
      return Promise.resolve(
        fail({
          code: 'git-failed',
          message: `fatal: a branch named '${name}' already exists`,
        }),
      );
    this.renames.push({ path, name });
    return Promise.resolve(ok(name));
  }

  override commit(
    folder: string,
    paths: readonly string[],
    message: string,
  ): Promise<Result<string | null, AppError>> {
    if (this.commitError !== undefined) return Promise.resolve(fail(this.commitError));
    if (!this.changed.delete(folder)) return Promise.resolve(ok(null));
    this.commits.push({ folder, paths, message });
    return Promise.resolve(ok(`commit-${String(this.commits.length)}`));
  }
}
