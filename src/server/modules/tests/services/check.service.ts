import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { TestRun } from '../../../../shared/schemas/sandbox.schema';
import type { RequestService } from './request.service';
import type { WaitService } from './wait.service';

/**
 * Testa umas baterias do código de uma pasta e espera o resultado: põe o pedido na fila do projeto
 * (a foto da pasta como está, numa vaga isolada) e espera a execução terminar.
 */
export class CheckService {
  constructor(
    private readonly request: RequestService,
    private readonly wait: WaitService,
  ) {}

  async execute(check: {
    readonly source: string;
    readonly suites: readonly string[];
    readonly requester: string;
    readonly agent?: string;
  }): Promise<Result<TestRun, AppError>> {
    const queued = await this.request.execute({
      source: check.source,
      suites: [...check.suites],
      requester: check.requester,
      agent: check.agent,
    });
    if (!queued.ok) return queued;
    return await this.wait.execute(queued.value.id, true);
  }
}
