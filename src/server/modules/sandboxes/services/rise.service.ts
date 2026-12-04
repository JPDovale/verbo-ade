import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { CreateService } from './create.service';
import type { Health, HealthService } from './health.service';
import type { Look, LookService } from './look.service';
import type { Owner } from './register.service';

/** Entre uma olhada no estado e outra, enquanto a aplicação sobe. */
const POLL_MS = 2000;

/** Os estados em que a subida acabou sem a aplicação de pé: caída ou parada. */
const DOWN: readonly Sandbox['status'][] = ['failed', 'stopped'];

/** Os estados em que as portas da aplicação podem responder: subindo ou no ar. */
const ALIVE: readonly Sandbox['status'][] = ['starting', 'running'];

/**
 * Como a subida ficou: como estava logo depois do pedido (sem esperar); como acabou (no ar com todas
 * as portas conferidas respondendo, caída ou parada), com a saúde de cada porta; sem todas
 * respondendo no tempo dado (ou ainda na fila), com como estava e a saúde de cada porta; ou sem
 * sandbox (a pessoa o apagou no meio).
 */
export type Risen =
  | { readonly kind: 'asked'; readonly sandbox: Sandbox; readonly path: string }
  | { readonly kind: 'settled'; readonly look: Look; readonly health: readonly Health[] }
  | { readonly kind: 'late'; readonly look: Look; readonly health: readonly Health[] }
  | { readonly kind: 'gone' };

/** Quanto esperar a subida acabar: nada (`wait` falso), ou até `minutes` minutos. */
export interface Patience {
  readonly wait: boolean;
  readonly minutes: number;
}

/**
 * Sobe a aplicação de uma pasta no sandbox dela (o que ela já tem, ou um novo) e, se pedirem, espera
 * ela ficar saudável (no ar, com cada porta conferida respondendo), cair ou parar, ou o tempo passar,
 * olhando o estado de tempos em tempos (a espera na fila do limite conta no tempo). Um sandbox que já
 * está no ar não sobe de novo: as portas dele são conferidas e, saudáveis, a resposta vem na hora.
 */
export class RiseService {
  constructor(
    private readonly create: CreateService,
    private readonly look: LookService,
    private readonly health: HealthService,
    private readonly clock: ClockProvider,
  ) {}

  async execute(
    folder: string,
    { wait, minutes }: Patience,
    owner?: Owner,
  ): Promise<Result<Risen, AppError>> {
    const begun = await this.create.execute(folder, owner);
    if (!begun.ok) return begun;
    // A pasta do sandbox: a raiz da worktree do caminho dado.
    const { path, id } = begun.value;
    if (!wait) return ok({ kind: 'asked', sandbox: begun.value, path });
    const looks = Math.max(1, Math.ceil((minutes * 60_000) / POLL_MS));
    for (let look = 0; ; look += 1) {
      const current = this.look.execute(path);
      if (current === null) return ok({ kind: 'gone' });
      const done = await this.verdict(id, current, look >= looks);
      if (done !== null) return ok(done);
      const slept = await this.clock.sleep(POLL_MS);
      if (!slept.ok) return slept;
    }
  }

  /**
   * Se a espera acaba com o sandbox como está agora: caído ou parado; no ar com cada porta conferida
   * respondendo; ou, na última olhada, sem tudo de pé. Senão (`null`), segue esperando. Subindo, a
   * própria subida confere as portas; elas só são conferidas aqui no ar, ou no fim do tempo.
   */
  private async verdict(id: string, current: Look, last: boolean): Promise<Risen | null> {
    const { status } = current.sandbox;
    if (DOWN.includes(status)) return { kind: 'settled', look: current, health: [] };
    const probing = status === 'running' || (last && ALIVE.includes(status));
    const health = probing ? await this.probe(id) : [];
    if (status === 'running' && health.every((one) => one.healthy))
      return { kind: 'settled', look: current, health };
    return last ? { kind: 'late', look: current, health } : null;
  }

  /** Confere as portas do sandbox agora (sem conseguir, nenhuma). */
  private async probe(id: string): Promise<readonly Health[]> {
    const probed = await this.health.execute(id);
    return probed.ok ? probed.value : [];
  }
}
