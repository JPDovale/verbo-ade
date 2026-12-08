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
 * próprio repositório principal (ou outro clone dele) e um repositório sem `origin` são recusados.
 */
export class AttachService {
  constructor(
    private readonly git: GitProvider,
    private readonly manifests: ManifestsRepository,
    private readonly opened: OpenedRepository,
    private readonly folders: FoldersService,
  ) {}

  async execute(project: string, folder: string): Promise<Result<ContextFolder[], AppError>> {
    const root = await this.git.root(folder);
    if (!root.ok) return root;
    const origin = await this.git.origin(root.value);
    if (!origin.ok) return origin;
    if (origin.value === null)
      return fail({
        code: 'no-origin',
        message: `O repositório em ${root.value} não tem origin: é pelo endereço dele que os outros devs acham o mesmo repositório no contexto.`,
      });
    const key = remoteKey(origin.value);
    const own = await this.git.origin(project);
    if (!own.ok) return own;
    if (root.value === project || (own.value !== null && remoteKey(own.value) === key))
      return fail({
        code: 'same-repository',
        message: 'Esta pasta é o próprio repositório principal do contexto.',
      });
    const listed = this.list(project, origin.value);
    if (!listed.ok) return listed;
    const noted = this.opened.clone(key, root.value);
    if (!noted.ok) return noted;
    return this.folders.execute(project);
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
