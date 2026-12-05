import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';

/** O que cria um sandbox: o projeto, o nome, de onde ele sai e a branch dele. */
export interface Creation {
  readonly project: string;
  readonly name: string;
  readonly from: string;
  readonly commit?: string | undefined;
  /** A branch nova (igual a `from`, a própria `from`; `null`, o HEAD solto em `from`). */
  readonly branch: string | null;
}

/**
 * A cópia de um sandbox: uma worktree limpa do repositório, numa pasta só dela (`<id>`, na pasta dos
 * sandboxes), a partir de qualquer branch, sem depender dos outros sandboxes nem da pasta do projeto.
 * Devolve o registro dela, ainda sem portas e sem gravar.
 */
export class CheckoutService {
  constructor(
    private readonly git: GitProvider,
    private readonly folders: DocumentsProvider,
    private readonly clock: ClockProvider,
  ) {}

  async execute(creation: Creation): Promise<Result<SandboxRecord, AppError>> {
    const root = await this.git.root(creation.project);
    if (!root.ok) return root;
    const branches = await this.git.branches(root.value);
    if (!branches.ok) return branches;
    if (!branches.value.includes(creation.from))
      return fail({
        code: 'unknown-branch',
        message: `A branch ${creation.from} não existe no repositório.`,
      });
    const token = this.clock.token();
    if (!token.ok) return token;
    const created = this.clock.now();
    if (!created.ok) return created;
    const id = `${slugify(creation.name) || 'sandbox'}-${token.value.slice(0, 6)}`;
    const folder = this.folders.prepare(id);
    if (!folder.ok) return folder;
    const { from, branch } = creation;
    const added = await this.git.addWorktree(root.value, folder.value, {
      from: creation.commit ?? from,
      branch,
    });
    if (!added.ok) {
      this.folders.remove(id);
      return added;
    }
    return ok({
      id,
      project: root.value,
      name: creation.name,
      path: folder.value,
      from,
      branch,
      ports: {},
      open: null,
      prepared: false,
      created: created.value,
    });
  }
}
