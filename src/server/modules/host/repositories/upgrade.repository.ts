import { hostEvents } from '../../../../shared/contracts/host.contract';
import type { Upgrade, UpgradeError } from '../../../../shared/schemas/host.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** De quanto em quanto tempo o progresso do download é avisado, no máximo (ms). */
const PROGRESS_EVERY_MS = 1_000;

/** As fases de uma sincronização que ainda não acabou (pronta conta: falta o reinício). */
const ONGOING: ReadonlySet<Upgrade['phase']> = new Set([
  'downloading',
  'verifying',
  'installing',
  'ready',
]);

/**
 * A sincronização do servidor sem interface com uma versão: a que está andando (ou a última), só na
 * memória: um reinício a esquece, e a interface pede de novo. Cada mudança vai aos clientes pelo
 * `host:upgrading`: a de fase sempre, a do download no máximo uma vez por segundo.
 */
export class UpgradeRepository {
  private last: Upgrade | null = null;
  /** Quando o último aviso saiu (ms), para espaçar os do download. */
  private told = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly transport: TransportProvider,
    private readonly clock: ClockProvider,
  ) {}

  /** A sincronização de agora (ou a última); `null` quando nenhuma começou desde que o servidor subiu. */
  state(): Upgrade | null {
    return this.last;
  }

  /** Se há uma sincronização que ainda não acabou (baixando, conferindo, instalando ou pronta). */
  ongoing(): boolean {
    return this.last !== null && ONGOING.has(this.last.phase);
  }

  /** Começa a sincronização com uma versão, baixando. */
  start(version: string): Upgrade {
    return this.tell({
      version,
      phase: 'downloading',
      received: null,
      total: null,
      error: null,
    });
  }

  /** Passa a sincronização para outra fase (conferindo, instalando ou pronta). */
  enter(phase: 'verifying' | 'installing' | 'ready'): Upgrade | null {
    return this.last === null ? null : this.tell({ ...this.last, phase });
  }

  /** O download andou: avisa só se o último aviso saiu há um segundo ou mais. */
  advance(received: number, total: number | null): Upgrade | null {
    if (this.last === null) return null;
    this.last = { ...this.last, received, total };
    const now = this.now();
    if (now - this.told < PROGRESS_EVERY_MS) return this.last;
    return this.tell(this.last);
  }

  /** A sincronização falhou, com o motivo. */
  fail(error: UpgradeError): Upgrade | null {
    return this.last === null ? null : this.tell({ ...this.last, phase: 'failed', error });
  }

  private tell(upgrade: Upgrade): Upgrade {
    this.last = upgrade;
    this.told = this.now();
    this.transport.publish(hostEvents.upgrading, upgrade);
    return upgrade;
  }

  /** A hora de agora em ms; sem relógio, nenhuma espera entre os avisos. */
  private now(): number {
    const now = this.clock.now();
    return now.ok ? Date.parse(now.value) : Number.POSITIVE_INFINITY;
  }
}
