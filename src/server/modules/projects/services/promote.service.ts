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
 *
 * O novo principal precisa estar limpo (nada do Verbo além de um `verbo.yaml` só com o nome), e os
 * gatilhos chegam desligados para todas as pessoas: nenhuma automação dispara sozinha num repositório
 * diferente do que foi pensado para ela.
 *
 * Nada se perde no meio do caminho: a estrutura é copiada para o novo principal e só sai do antigo
 * depois que os dois manifestos foram gravados. Se a cópia ou um manifesto falha, o novo volta a
 * ser como era (sem a cópia, com o manifesto de antes) e o antigo fica intacto.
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
    const copied = this.land(project, target.value.root);
    if (!copied.ok) return copied;
    const written = this.rewrite(project, target.value, own.value, ready.value);
    if (!written.ok) {
      this.structure.discard(target.value.root, copied.value);
      return written;
    }
    // A troca já aconteceu: se o antigo não consegue largar a cópia dele, ela só sobra lá (ninguém
    // mais lê a estrutura de um repositório que aponta para outro principal).
    this.structure.discard(project, copied.value);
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
    const main = await this.git.main(root.value);
    if (!main.ok) return main;
    if (main.value !== root.value)
      return fail({
        code: 'worktree',
        message: `${root.value} é uma worktree de ${main.value}: o principal precisa ser o clone, não uma cópia que pode sumir.`,
      });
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

  /**
   * O novo principal não pode ter nada do Verbo além de um `verbo.yaml` só com o nome: nem agentes,
   * nem salas, gatilhos ou pessoas, nem a receita do sandbox, a fila de comandos, as métricas ou a
   * branch base. Assim a troca não esconde nem mistura nada. Devolve o manifesto dele de agora, para
   * voltar a ele se a troca falhar.
   */
  private ready(root: string): Result<Manifest | null, AppError> {
    const manifest = this.manifests.read(root);
    if (!manifest.ok) return manifest;
    if ((manifest.value?.folders ?? []).length > 0)
      return fail({
        code: 'already-primary',
        message: `O repositório em ${root} já é o principal de outro contexto.`,
      });
    const configured = this.structure.configured(root);
    if (!configured.ok) return configured;
    const settings = Object.keys(manifest.value ?? {}).filter(
      (key) => key !== 'version' && key !== 'name',
    );
    const found = [...configured.value, ...settings.map((key) => `${key} no verbo.yaml`)];
    if (found.length > 0)
      return fail({
        code: 'verbo-configured',
        message: `A .verbo de ${root} já tem configuração do Verbo (${found.join(', ')}): o principal só passa para um repositório sem agentes nem configuração própria.`,
      });
    return manifest;
  }

  /**
   * A estrutura copiada para o novo principal, com os gatilhos de todas as pessoas desligados (cada
   * uma liga de novo os que quiser lá). Se desligar falha, a cópia sai. Devolve as pastas copiadas.
   */
  private land(project: string, root: string): Result<readonly string[], AppError> {
    const copied = this.structure.copy(project, root);
    if (!copied.ok) return copied;
    const disarmed = this.structure.disarm(root);
    if (disarmed.ok) return copied;
    this.structure.discard(root, copied.value);
    return disarmed;
  }

  /**
   * Os dois `verbo.yaml`: o novo principal com o contexto, o antigo apontando para ele. Se um deles
   * falha, o do novo volta a ser o de antes (ou sai, se ele não tinha um).
   */
  private rewrite(
    project: string,
    target: Target,
    own: string,
    previous: Manifest | null,
  ): Result<unknown, AppError> {
    const { manifest } = target;
    const others = (manifest.folders ?? []).filter(
      (entry) => remoteKey(entry.remote) !== remoteKey(target.remote),
    );
    const promoted = this.manifests.write(target.root, {
      version: 1,
      name: manifest.name,
      ...(previous?.base === undefined ? {} : { base: previous.base }),
      folders: [...others, { remote: own, name: remoteName(own) }],
    });
    const pointed = promoted.ok
      ? this.manifests.write(project, {
          version: 1,
          name: manifest.name,
          ...(manifest.base === undefined ? {} : { base: manifest.base }),
          context: target.remote,
        })
      : promoted;
    if (pointed.ok) return pointed;
    const restored = this.restore(target.root, previous);
    if (restored.ok) return pointed;
    return fail({
      code: pointed.error.code,
      message: `${pointed.error.message} E o verbo.yaml de ${target.root} não voltou a ser o de antes: ${restored.error.message}`,
    });
  }

  /** Devolve ao repositório o manifesto que ele tinha antes da troca. */
  private restore(root: string, previous: Manifest | null): Result<unknown, AppError> {
    return previous === null ? this.manifests.remove(root) : this.manifests.write(root, previous);
  }
}
