import { sidecarOf } from '../../../../shared/kernel/sidecar';
import type { AppError } from '../../../../shared/kernel/error';
import { diskPathIn } from '../../../../shared/kernel/place';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { ComposeProvider } from '../../../shared/providers/compose/compose.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { ContainersProvider, Route } from '../../../shared/providers/containers/containers.provider';
import { PlanService, type Composed } from './plan.service';

/** A pasta do docker de um sandbox: ao lado da cópia dele, ou a que o registro guarda (fora do git). */
function dockerFolderOf(record: SandboxRecord): string {
  return sidecarOf(record);
}

/**
 * O nome do projeto de um compose fora do sandbox: o `name:`, senão a pasta do arquivo (na raiz, a
 * pasta do repositório).
 */
function projectOf(composed: Composed, record: SandboxRecord): string {
  const folders = [...record.project.split(/[\\/]/), ...composed.file.split('/').slice(0, -1)];
  return composed.name ?? folders.filter((folder) => folder !== '').at(-1) ?? 'sandbox';
}

/** O nome do arquivo, sem as pastas. */
function baseName(file: string): string {
  return file.split('/').at(-1) ?? file;
}

/**
 * Isola os composes de um sandbox: grava a cópia reescrita de cada um (sem nome fixo de container,
 * com as portas do sandbox, um projeto só dele e os serviços que ele não escolheu desligados) e o
 * `docker` do sandbox, que leva todo `docker compose` rodado na cópia a essas cópias e não sobe os
 * desligados nem quando um script os nomeia. Devolve o que o ambiente da aplicação ganha (o `docker`
 * do sandbox à frente no PATH); sem composes na receita, nada.
 */
export class IsolateService {
  constructor(
    private readonly disk: DocumentsProvider,
    private readonly compose: ComposeProvider,
    private readonly containers: ContainersProvider,
  ) {}

  execute(
    record: SandboxRecord,
    composes: readonly Composed[],
    moves: Readonly<Record<number, number>>,
  ): Result<Record<string, string>, AppError> {
    if (composes.length === 0) return ok({});
    const folder = dockerFolderOf(record);
    // Os serviços que quem subiu o sandbox não escolheu ficam desligados nas cópias.
    const { off } = PlanService.containersOf(composes, record.services);
    const routes: Route[] = [];
    for (const [at, composed] of composes.entries()) {
      const project = projectOf(composed, record);
      const ports = composed.published.flatMap((port) => {
        const leased = record.ports[port.name];
        return leased === undefined ? [] : [{ ...port, port: leased }];
      });
      const rewritten = this.compose.rewrite(composed.text, {
        project: `${project}-${record.id}`,
        ports,
        moves,
        off,
      });
      if (!rewritten.ok) return rewritten;
      const name = `${String(at + 1)}-${baseName(composed.file)}`;
      const copy = `${folder}/${name}`;
      const written = this.disk.writeText(diskPathIn(folder, name), rewritten.value);
      if (!written.ok) return written;
      routes.push({ file: `${record.path}/${composed.file}`, rewritten: copy, project });
    }
    // Nomeado (`docker compose up -d postgres`), o serviço passaria por cima do profile desligado.
    const shim = this.containers.shim(folder, record.id, routes, off);
    return shim.ok ? ok({ PATH: `${folder}:\${PATH}` }) : shim;
  }
}
