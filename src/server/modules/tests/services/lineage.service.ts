import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { ManifestsRepository } from '../../projects/repositories/manifests.repository';
import type { RecordsRepository } from '../../sandboxes/repositories/records.repository';

/** O nome de uma branch sem o `origin/` da frente (`origin/features` → `features`). */
function localOf(branch: string): string {
  return branch.replace(/^origin\//, '');
}

/**
 * A branch base do código de uma pasta, sem o `origin/`: a de onde ela saiu, se é um sandbox ou a
 * cópia de uma tarefa (uma vaga de testes não conta: ela só guarda a foto de outra pasta); senão, a
 * base do projeto dela (`.verbo/verbo.yaml`). `null` sem nenhuma.
 */
export class LineageService {
  constructor(
    private readonly records: RecordsRepository,
    private readonly manifests: ManifestsRepository,
    private readonly git: GitProvider,
  ) {}

  async execute(source: string): Promise<string | null> {
    const records = this.records.all();
    const own = records.ok ? records.value.find((record) => record.path === source) : undefined;
    if (own !== undefined && own.kind !== 'slot') return localOf(own.from);
    const project = await this.git.main(source);
    if (!project.ok) return null;
    const manifest = this.manifests.read(project.value);
    const base = manifest.ok ? manifest.value?.base : undefined;
    return base === undefined ? null : localOf(base);
  }
}
