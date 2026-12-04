import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ExecutionSpec } from '../../../../shared/schemas/spec.schema';
import type { SpecsRepository } from '../repositories/specs.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/**
 * A spec da execução de um chat (a da raiz dele, que vale para o orquestrador e para todos os que ele
 * chamou): o caminho estável, o texto da versão pedida (a atual, sem `version`) e todas as versões.
 * `null` quando a execução ainda não tem spec.
 */
export class SpecService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly specs: SpecsRepository,
  ) {}

  execute(input: {
    readonly id: string;
    readonly version?: number | undefined;
  }): Result<ExecutionSpec | null, AppError> {
    const root = this.transcripts.root(input.id);
    if (!root.ok) return root;
    const versions = this.specs.versions(root.value.id);
    if (!versions.ok) return versions;
    const last = versions.value.at(-1);
    if (last === undefined) return ok(null);
    const version = input.version ?? last.version;
    if (!versions.value.some((entry) => entry.version === version))
      return fail({
        code: 'not-found',
        message: `A spec desta execução não tem a versão ${String(version)}.`,
      });
    const text = this.specs.text(root.value.id, version);
    if (!text.ok) return text;
    const path = this.specs.path(root.value.id);
    if (!path.ok) return path;
    return ok({
      root: root.value.id,
      path: path.value,
      version,
      text: text.value,
      versions: versions.value,
    });
  }
}
