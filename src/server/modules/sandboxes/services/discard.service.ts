import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { DockerProvider } from '../../../shared/providers/docker/docker.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { GitProvider } from '../../../shared/providers/git/git.provider';

/**
 * Tira a cópia de um sandbox: os containers que ele subiu pelo compose saem (com os volumes), a
 * worktree sai do repositório (a branch fica) e as pastas dele somem.
 */
export class DiscardService {
  constructor(
    private readonly git: GitProvider,
    private readonly folders: DocumentsProvider,
    private readonly docker: DockerProvider,
  ) {}

  async execute(record: SandboxRecord): Promise<Result<string, AppError>> {
    const downed = await this.docker.down(`${record.path}.docker`, record.path);
    if (!downed.ok) return downed;
    const removed = this.git.removeWorktree(record.project, record.path);
    if (!removed.ok) return removed;
    const cleaned = this.folders.remove(record.id);
    if (!cleaned.ok) return cleaned;
    const sidecar = this.folders.remove(`${record.id}.docker`);
    return sidecar.ok ? ok(record.path) : sidecar;
  }
}
