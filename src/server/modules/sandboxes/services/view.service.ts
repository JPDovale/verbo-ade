import type { Sandbox, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { RunsRepository } from '../repositories/runs.repository';

/**
 * Um sandbox como a interface o vê: o registro (e se é a cópia de uma tarefa), o estado de agora, o
 * endereço e o erro.
 */
export class ViewService {
  constructor(private readonly runs: RunsRepository) {}

  execute(record: SandboxRecord): Sandbox {
    const port = record.open === null ? undefined : record.ports[record.open];
    return {
      id: record.id,
      kind: record.kind === 'task' ? 'task' : 'sandbox',
      project: record.project,
      name: record.name,
      path: record.path,
      from: record.from,
      branch: record.branch,
      ports: { ...record.ports },
      status: this.runs.status(record.id),
      url: port === undefined ? null : `http://localhost:${String(port)}`,
      error: this.runs.error(record.id),
    };
  }
}
