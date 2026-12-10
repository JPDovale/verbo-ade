import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { QueueRepository } from '../repositories/queue.repository';
import type { CancelService } from './cancel.service';
import type { WaitService } from './wait.service';

/** O que fazer com uma execução: olhar (ou esperar ela terminar), ou cancelar a que se pediu. */
export type Following = { readonly wait: boolean } | { readonly cancelBy: string };

/**
 * A execução, o caminho do log completo dela (`null` enquanto não há um guardado) e, com um, o limite
 * de testes da máquina.
 */
export interface Followed {
  readonly run: TestRun;
  readonly log: string | null;
  readonly machine?: number;
}

/** Acompanha uma execução de testes: olha, espera ou cancela (só quem a pediu cancela). */
export class FollowService {
  constructor(
    private readonly wait: WaitService,
    private readonly cancel: CancelService,
    private readonly queue: QueueRepository,
  ) {}

  async execute(id: string, following: Following): Promise<Result<Followed, AppError>> {
    const run =
      'cancelBy' in following
        ? await this.cancelled(id, following.cancelBy)
        : await this.wait.execute(id, following.wait);
    if (!run.ok) return run;
    const machine = this.queue.machine();
    return ok({
      run: run.value,
      log: this.queue.logPath(id),
      ...(machine === null ? {} : { machine }),
    });
  }

  private cancelled(id: string, requester: string): Promise<Result<TestRun, AppError>> {
    const run = this.queue.get(id);
    if (run === undefined || run.requester === requester) return this.cancel.execute(id);
    return Promise.resolve(
      fail({
        code: 'not-yours',
        message: `A execução ${id} não foi pedida por esta conversa: só quem pediu pode cancelar.`,
      }),
    );
  }
}
