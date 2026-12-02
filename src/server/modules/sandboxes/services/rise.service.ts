import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { CreateService } from './create.service';
import type { Look, LookService } from './look.service';
import type { Owner } from './register.service';

/** Entre uma olhada no estado e outra, enquanto a aplicação sobe. */
const POLL_MS = 2000;

/** Os estados em que a subida acabou: no ar, caída ou parada. */
const SETTLED: readonly Sandbox['status'][] = ['running', 'failed', 'stopped'];

/**
 * Como a subida ficou: como estava logo depois do pedido (sem esperar, ou já no ar), como acabou (no
 * ar, caída ou parada), sem resposta no tempo dado, ou sem sandbox (a pessoa o apagou no meio).
 */
export type Risen =
  | { readonly kind: 'asked'; readonly sandbox: Sandbox; readonly path: string }
  | { readonly kind: 'settled'; readonly look: Look }
  | { readonly kind: 'late'; readonly path: string }
  | { readonly kind: 'gone' };

/** Quanto esperar a subida acabar: nada (`wait` falso), ou até `minutes` minutos. */
export interface Patience {
  readonly wait: boolean;
  readonly minutes: number;
}

/**
 * Sobe a aplicação de uma pasta no sandbox dela (o que ela já tem, ou um novo) e, se pedirem, espera
 * a subida acabar (no ar, caída ou parada) ou o tempo passar, olhando o estado de tempos em tempos.
 */
export class RiseService {
  constructor(
    private readonly create: CreateService,
    private readonly look: LookService,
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
    const { path } = begun.value;
    if (!wait || begun.value.status === 'running')
      return ok({ kind: 'asked', sandbox: begun.value, path });
    const looks = Math.max(1, Math.ceil((minutes * 60_000) / POLL_MS));
    for (let look = 1; look <= looks; look += 1) {
      const slept = await this.clock.sleep(POLL_MS);
      if (!slept.ok) return slept;
      const current = this.look.execute(path);
      if (current === null) return ok({ kind: 'gone' });
      if (SETTLED.includes(current.sandbox.status)) return ok({ kind: 'settled', look: current });
    }
    return ok({ kind: 'late', path });
  }
}
