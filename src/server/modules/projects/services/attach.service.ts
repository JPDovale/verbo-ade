import type { AppError } from '../../../../shared/kernel/error';
import { remoteKey, remoteName } from '../../../../shared/kernel/remote';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { ContextFolder } from '../../../../shared/schemas/project.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { ManifestsRepository } from '../repositories/manifests.repository';
import type { OpenedRepository } from '../repositories/opened.repository';
import type { FoldersService } from './folders.service';

/** O nome da última pasta do caminho (com barras do Unix ou do Windows). */
function folderName(path: string): string {
  return path.split(/[\\/]/).findLast((part) => part !== '') ?? path;
}

/**
 * Junta ao contexto de um projeto o repositório git que contém a pasta: o `origin` dele vai para o
 * `verbo.yaml` do projeto (versionado: o time inteiro passa a ter a pasta no contexto) e o caminho
 * dele, para esta máquina. Se o repositório já está no contexto, só anota onde está o clone aqui. O
 * próprio repositório principal (ou outro clone dele), um repositório sem `origin` e uma worktree (uma
 * cópia que pode sumir) são recusados. Uma pasta sem `verbo.yaml` ganha um, só com o nome: é ele que
 * diz que o repositório é do Verbo (as métricas dos chats nela vão para lá).
 */
export class AttachService {
  constructor(
    private readonly git: GitProvider,
    private readonly manifests: ManifestsRepository,
    private readonly opened: OpenedRepository,
    private readonly folders: FoldersService,
  ) {}

  async execute(project: string, folder: string): Promise<Result<ContextFolder[], AppError>> {
    const root = await this.clone(folder);
    if (!root.ok) return root;
    const origin = await this.git.origin(root.value);
    if (!origin.ok) return origin;
    if (origin.value === null)
      return fail({
        code: 'no-origin',
        message: `O repositório em ${root.value} não tem origin: é pelo endereço dele que os outros devs acham o mesmo repositório no contexto.`,
      });
    const key = remoteKey(origin.value);
    const other = await this.other(project, root.value, key);
    if (!other.ok) return other;
    const listed = this.list(project, origin.value);
    if (!listed.ok) return listed;
    const marked = this.marked(root.value, origin.value);
    if (!marked.ok) return marked;
    const noted = this.opened.clone(key, root.value);
    if (!noted.ok) return noted;
    return this.folders.execute(project);
  }

  /** O repositório não é o próprio principal (nem outro clone dele, pela chave do `origin`). */
  private async other(
    project: string,
    root: string,
    key: string,
  ): Promise<Result<unknown, AppError>> {
    const own = await this.git.origin(project);
    if (!own.ok) return own;
    if (root !== project && (own.value === null || remoteKey(own.value) !== key)) return own;
    return fail({
      code: 'same-repository',
      message: 'Esta pasta é o próprio repositório principal do contexto.',
    });
  }

  /** A raiz do clone que contém a pasta; a de uma worktree é recusada. */
  private async clone(folder: string): Promise<Result<string, AppError>> {
    const root = await this.git.root(folder);
    if (!root.ok) return root;
    const main = await this.git.main(root.value);
    if (!main.ok) return main;
    if (main.value === root.value) return root;
    return fail({
      code: 'worktree',
      message: `${root.value} é uma worktree de ${main.value}: indique o clone do repositório, não uma cópia de trabalho.`,
    });
  }

  /** A pasta com um `verbo.yaml` (o que já existe fica como está). */
  private marked(root: string, remote: string): Result<unknown, AppError> {
    const manifest = this.manifests.read(root);
    if (!manifest.ok || manifest.value !== null) return manifest;
    return this.manifests.write(root, { version: 1, name: remoteName(remote) });
  }

  /** O repositório na lista do `verbo.yaml` do projeto (já na lista, nada muda). */
  private list(project: string, remote: string): Result<unknown, AppError> {
    const manifest = this.manifests.read(project);
    if (!manifest.ok) return manifest;
    if (manifest.value?.context !== undefined)
      return fail({
        code: 'member',
        message: `Este repositório é uma pasta do contexto de ${manifest.value.context}: junte as pastas pelo principal.`,
      });
    const current = manifest.value ?? { version: 1 as const, name: folderName(project) };
    const folders = current.folders ?? [];
    if (folders.some((listed) => remoteKey(listed.remote) === remoteKey(remote))) return manifest;
    return this.manifests.write(project, {
      ...current,
      folders: [...folders, { remote, name: remoteName(remote) }],
    });
  }
}
