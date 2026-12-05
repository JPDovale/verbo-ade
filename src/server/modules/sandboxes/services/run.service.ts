import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { PortsProvider } from '../../../shared/providers/ports/ports.provider';
import type { SupervisorProvider } from '../../../shared/providers/supervisor/supervisor.provider';
import type { RunsRepository } from '../repositories/runs.repository';
import type { Check } from './health.service';

/**
 * Roda um comando na cópia de um sandbox até ele sair, com a saída indo para o sandbox e o comando
 * guardado como o que roda nele agora (é ele que parar interrompe). Com as portas a conferir
 * (`watch`), o sandbox fica `starting` e passa a `running` quando todas responderem (cada uma que
 * responde fica anotada como saudável). Devolve o código de saída. Sem prazo, de propósito: a
 * aplicação é um servidor que fica no ar até alguém parar (e a limpeza apaga o sandbox sem uso), e os
 * passos de `setup`/`seed` rodam sem entrada e param pelo botão (ver `docs/servidor.md`).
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
    watch?: readonly Check[],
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
      if (await this.ready(record.id, watch, spawned.value.exit))
        this.runs.set(record.id, 'running');
    }
    const code = await spawned.value.exit;
    this.runs.bind(record.id, undefined);
    return ok(code);
  }

  /**
   * Espera cada porta responder: todas são esperadas ao mesmo tempo, e cada uma que responde fica
   * anotada como saudável, na ordem. `true` com todas respondendo, ainda subindo.
   */
  private async ready(
    id: string,
    watch: readonly Check[],
    exit: Promise<unknown>,
  ): Promise<boolean> {
    for (const check of watch) this.runs.heal(id, check.variable, false);
    const waits = watch.map((check) => this.ports.ready(check.port, check.path, exit));
    let all = true;
    for (const [index, waiting] of waits.entries()) {
      const ready = await waiting;
      const healthy = ready.ok && ready.value;
      const check = watch[index];
      if (healthy && check !== undefined) this.runs.heal(id, check.variable, true);
      all &&= healthy;
    }
    return all && this.runs.status(id) === 'starting';
  }
}
