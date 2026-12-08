import type { AppError } from '../../../../shared/kernel/error';
import { remoteKey, remoteName } from '../../../../shared/kernel/remote';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Manifest } from '../../../../shared/schemas/project.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { ManifestsRepository } from '../repositories/manifests.repository';
import type { OpenedRepository } from '../repositories/opened.repository';
import type { StructureRepository } from '../repositories/structure.repository';

/** O repositório que vira o principal: onde ele está aqui, o `origin` dele e o contexto de agora. */
interface Target {
  readonly root: string;
  readonly remote: string;
  readonly manifest: Manifest;
}

/**
 * Troca o repositório principal de um contexto por uma das pastas dele. A estrutura (agentes, salas,
 * gatilhos e pessoas) muda de `.verbo`; o `verbo.yaml` do novo principal ganha o nome do contexto e
 * a lista das pastas (com o principal antigo no lugar dele), e o do antigo passa a apontar para o
 * novo (`context`). Nada é commitado: os dois repositórios ficam com as mudanças para a pessoa
 * commitar. Nesta máquina, o projeto aberto passa a ser o novo principal.
 */
export class PromoteService {
  constructor(
    private readonly git: GitProvider,
    private readonly manifests: ManifestsRepository,
    private readonly opened: OpenedRepository,
    private readonly structure: StructureRepository,
  ) {}

  async execute(project: string, folder: string): Promise<Result<string, AppError>> {
    const manifest = this.manifests.read(project);
    if (!manifest.ok) return manifest;
    const target = await this.target(manifest.value, folder);
    if (!target.ok) return target;
    const own = await this.origin(project);
    if (!own.ok) return own;
    const ready = this.ready(target.value.root);
    if (!ready.ok) return ready;
    const moved = this.structure.move(project, target.value.root);
    if (!moved.ok) return moved;
    const written = this.rewrite(project, target.value, own.value);
    if (!written.ok) return written;
    const replaced = this.opened.replace(project, target.value.root);
    if (!replaced.ok) return replaced;
    const noted = this.opened.clone(remoteKey(own.value), project);
    return noted.ok ? ok(target.value.root) : noted;
  }

  /** O `origin` do principal de agora, que entra na lista das pastas do novo. */
  private async origin(project: string): Promise<Result<string, AppError>> {
    const own = await this.git.origin(project);
    if (!own.ok) return own;
    if (own.value !== null) return ok(own.value);
    return fail({
      code: 'no-origin',
      message: `O repositório em ${project} não tem origin: o novo principal precisa dele para achá-lo no contexto.`,
    });
  }

  /** A pasta, se ela é um clone de um dos repositórios do contexto. */
  private async target(
    manifest: Manifest | null,
    folder: string,
  ): Promise<Result<Target, AppError>> {
    const root = await this.git.root(folder);
    if (!root.ok) return root;
    const origin = await this.git.origin(root.value);
    if (!origin.ok) return origin;
    const listed = (manifest?.folders ?? []).find(
      (entry) => origin.value !== null && remoteKey(entry.remote) === remoteKey(origin.value),
    );
    if (manifest === null || listed === undefined)
      return fail({
        code: 'not-in-context',
        message: `O repositório em ${root.value} não é uma das pastas do contexto.`,
      });
    return ok({ root: root.value, remote: listed.remote, manifest });
  }

  /** O novo principal não pode já ter uma estrutura (nem ser o principal de outro contexto). */
  private ready(root: string): Result<unknown, AppError> {
    const manifest = this.manifests.read(root);
    if (!manifest.ok) return manifest;
    if ((manifest.value?.folders ?? []).length > 0)
      return fail({
        code: 'already-primary',
        message: `O repositório em ${root} já é o principal de outro contexto.`,
      });
    const occupied = this.structure.occupied(root);
    if (!occupied.ok) return occupied;
    if (occupied.value.length > 0)
      return fail({
        code: 'structure-exists',
        message: `A .verbo de ${root} já tem ${occupied.value.join(', ')}: tire de lá antes de trocar o principal.`,
      });
    return manifest;
  }

  /** Os dois `verbo.yaml`: o novo principal com o contexto, o antigo apontando para ele. */
  private rewrite(project: string, target: Target, own: string): Result<unknown, AppError> {
    const { manifest } = target;
    const previous = this.manifests.read(target.root);
    if (!previous.ok) return previous;
    const others = (manifest.folders ?? []).filter(
      (entry) => remoteKey(entry.remote) !== remoteKey(target.remote),
    );
    const promoted = this.manifests.write(target.root, {
      version: 1,
      name: manifest.name,
      ...(previous.value?.base === undefined ? {} : { base: previous.value.base }),
      folders: [...others, { remote: own, name: remoteName(own) }],
    });
    if (!promoted.ok) return promoted;
    return this.manifests.write(project, {
      version: 1,
      name: manifest.name,
      ...(manifest.base === undefined ? {} : { base: manifest.base }),
      context: target.remote,
    });
  }
}
