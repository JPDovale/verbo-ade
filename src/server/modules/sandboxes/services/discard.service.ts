import { sidecarOf } from '../../../../shared/kernel/sidecar';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';

/**
 * Tira um sandbox: os containers que ele subiu pelo compose saem (com os volumes) e a pasta do
 * `docker` dele some. Uma cópia (a de uma tarefa, ou uma antiga, sem a pasta do docker à parte) sai
 * também do repositório (a worktree sai, a branch fica); a pasta de quem chamou (um sandbox
 * registrado nela) fica como está.
 */
export class DiscardService {
  constructor(
    private readonly git: GitProvider,
    private readonly folders: DocumentsProvider,
    private readonly containers: ContainersProvider,
  ) {}

  async execute(record: SandboxRecord): Promise<Result<string, AppError>> {
    // Só uma cópia tem o que devolver à pessoa (o que os containers criaram nela como root).
    const copy = record.sidecar === undefined;
    const downed = await this.containers.down(sidecarOf(record), copy ? record.path : '');
    if (!downed.ok) return downed;
    if (copy) {
      const removed = await this.git.removeWorktree(record.project, record.path);
      if (!removed.ok) return removed;
      const cleaned = this.folders.remove(record.id);
      if (!cleaned.ok) return cleaned;
    }
    const sidecar = this.folders.remove(`${record.id}.docker`);
    return sidecar.ok ? ok(record.path) : sidecar;
  }
}
