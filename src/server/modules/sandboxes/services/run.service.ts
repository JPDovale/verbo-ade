import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { PortsProvider } from '../../../shared/providers/ports/ports.provider';
import type { SupervisorProvider } from '../../../shared/providers/supervisor/supervisor.provider';
import type { RunsRepository } from '../repositories/runs.repository';

/**
 * Roda um comando na cópia de um sandbox até ele sair, com a saída indo para o sandbox e o comando
 * guardado como o que roda nele agora (é ele que parar interrompe). Com uma porta (`watch`), o
 * sandbox fica `starting` e passa a `running` quando a porta responder. Devolve o código de saída.
 */
export class RunService {
  constructor(
    private readonly runs: RunsRepository,
    private readonly supervisor: SupervisorProvider,
    private readonly ports: PortsProvider,
  ) {}

  async execute(
    record: SandboxRecord,
    script: string,
    env: Readonly<Record<string, string>>,
    watch?: number,
  ): Promise<Result<number | null, AppError>> {
    this.runs.append(record.id, `▸ ${script}\n`);
    const spawned = this.supervisor.spawn(script, record.path, env);
    if (!spawned.ok) {
      this.runs.set(record.id, 'failed', spawned.error.message);
      return spawned;
    }
    spawned.value.onOutput((text) => this.runs.append(record.id, text));
    this.runs.bind(record.id, spawned.value);
    if (watch !== undefined) {
      this.runs.set(record.id, 'starting');
      const ready = await this.ports.ready(watch, spawned.value.exit);
      if (ready.ok && ready.value && this.runs.status(record.id) === 'starting')
        this.runs.set(record.id, 'running');
    }
    const code = await spawned.value.exit;
    this.runs.bind(record.id, undefined);
    return ok(code);
  }
}
