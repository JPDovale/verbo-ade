import type { AppError } from '../../../../shared/kernel/error';
import { remoteKey, remoteName } from '../../../../shared/kernel/remote';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { ContextFolder } from '../../../../shared/schemas/project.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { ManifestsRepository } from '../repositories/manifests.repository';
import type { OpenedRepository } from '../repositories/opened.repository';

/** Uma pasta ao lado da dada, na mesma pasta de cima (com a barra que o caminho já usa). */
function siblingOf(path: string, name: string): string {
  const separator = path.includes('\\') && !path.includes('/') ? '\\' : '/';
  const parent = path.replace(/[\\/]+$/, '').replace(/[\\/][^\\/]*$/, '');
  return `${parent}${separator}${name}`;
}

/**
 * As outras pastas do contexto de um projeto: as do `verbo.yaml` dele, cada uma com onde está nesta
 * máquina. Um clone ainda não indicado é procurado ao lado do projeto (a pasta com o nome do
 * repositório, se o `origin` dela é o mesmo) e, achado, fica anotado; um clone anotado que sumiu
 * (ou trocou de `origin`) volta a não ter lugar.
 */
export class FoldersService {
  constructor(
    private readonly git: GitProvider,
    private readonly manifests: ManifestsRepository,
    private readonly opened: OpenedRepository,
  ) {}

  async execute(project: string): Promise<Result<ContextFolder[], AppError>> {
    const manifest = this.manifests.read(project);
    if (!manifest.ok) return manifest;
    const clones = this.opened.clones();
    if (!clones.ok) return clones;
    const folders: ContextFolder[] = [];
    for (const folder of manifest.value?.folders ?? []) {
      const noted = clones.value[remoteKey(folder.remote)];
      const path =
        noted !== undefined && (await this.holds(noted, folder.remote))
          ? noted
          : await this.nearby(project, folder.remote);
      folders.push({ ...folder, path });
    }
    return ok(folders);
  }

  /** Se a pasta é a raiz de um clone desse `origin`. */
  private async holds(path: string, remote: string): Promise<boolean> {
    const root = await this.git.root(path);
    if (!root.ok || root.value !== path) return false;
    const origin = await this.git.origin(path);
    return origin.ok && origin.value !== null && remoteKey(origin.value) === remoteKey(remote);
  }

  /** O clone ao lado do projeto, com o nome do repositório, anotado nesta máquina; `null` sem ele. */
  private async nearby(project: string, remote: string): Promise<string | null> {
    const candidate = siblingOf(project, remoteName(remote));
    if (!(await this.holds(candidate, remote))) return null;
    const noted = this.opened.clone(remoteKey(remote), candidate);
    return noted.ok ? candidate : null;
  }
}
