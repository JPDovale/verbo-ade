import type { Sandbox, SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { RunsRepository } from '../repositories/runs.repository';

/**
 * Um registro como a interface o vê: o que ele é, o estado de agora, o endereço, o erro, na fila (com
 * um limite da máquina) por que espera agora e, subindo ou no ar, se cada porta conferida responde (o
 * ponto do sandbox mostra a saúde). A cópia
 * criada para um chat ou uma tarefa é só uma worktree até a aplicação ser iniciada nela: daí em
 * diante (com as portas reservadas) é um sandbox de tarefa.
 */
export class ViewService {
  constructor(private readonly runs: RunsRepository) {}

  execute(record: SandboxRecord): Sandbox {
    const port = record.open === null ? undefined : record.ports[record.open];
    const status = this.runs.status(record.id);
    const idle = status === 'stopped' && Object.keys(record.ports).length === 0;
    const health = this.runs.health(record.id);
    const waitsFor = this.runs.reason(record.id);
    const copy = idle ? 'worktree' : 'task';
    return {
      id: record.id,
      kind: record.kind === 'task' ? copy : 'sandbox',
      project: record.project,
      name: record.name,
      path: record.path,
      from: record.from,
      branch: record.branch,
      ports: { ...record.ports },
      status,
      url: port === undefined ? null : `http://localhost:${String(port)}`,
      error: this.runs.error(record.id),
      ...(record.chat === undefined ? {} : { chat: record.chat }),
      ...(Object.keys(health).length === 0 ? {} : { health: { ...health } }),
      ...(waitsFor === undefined ? {} : { waitsFor }),
    };
  }
}
