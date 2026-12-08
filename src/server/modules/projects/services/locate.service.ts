import type { AppError } from '../../../../shared/kernel/error';
import { remoteKey, remoteName } from '../../../../shared/kernel/remote';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { OpenedRepository } from '../repositories/opened.repository';

/** Uma pasta ao lado da dada, na mesma pasta de cima (com a barra que o caminho já usa). */
function siblingOf(path: string, name: string): string {
  const separator = path.includes('\\') && !path.includes('/') ? '\\' : '/';
  const parent = path.replace(/[\\/]+$/, '').replace(/[\\/][^\\/]*$/, '');
  return `${parent}${separator}${name}`;
}

/**
 * Onde está, nesta máquina, o clone de um repositório de um contexto: o anotado, se ele ainda é a
 * raiz de um clone desse `origin`; senão, a pasta com o nome do repositório ao lado do projeto (se o
 * `origin` dela é o mesmo), que fica anotada; `null` sem nenhum dos dois.
 */
export class LocateService {
  constructor(
    private readonly git: GitProvider,
    private readonly opened: OpenedRepository,
  ) {}

  async execute(project: string, remote: string): Promise<Result<string | null, AppError>> {
    const clones = this.opened.clones();
    if (!clones.ok) return clones;
    const noted = clones.value[remoteKey(remote)];
    if (noted !== undefined && (await this.holds(noted, remote))) return ok(noted);
    const candidate = siblingOf(project, remoteName(remote));
    if (!(await this.holds(candidate, remote))) return ok(null);
    const kept = this.opened.clone(remoteKey(remote), candidate);
    return ok(kept.ok ? candidate : null);
  }

  /** Se a pasta é a raiz de um clone desse `origin` (uma worktree dele não conta). */
  private async holds(path: string, remote: string): Promise<boolean> {
    const root = await this.git.main(path);
    if (!root.ok || root.value !== path) return false;
    const origin = await this.git.origin(path);
    return origin.ok && origin.value !== null && remoteKey(origin.value) === remoteKey(remote);
  }
}
