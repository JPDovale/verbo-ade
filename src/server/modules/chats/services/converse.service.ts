import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Turn, TurnEvent, TurnOutcome } from '../../../../shared/schemas/chat.schema';
import type { AccountEnvironment, Provider } from '../../../../shared/schemas/connection.schema';
import type { GateService } from '../../commands/services/gate.service';
import type { RuntimeService } from '../../connections/services/runtime.service';

/**
 * Um turno no harness da conta, com a fila de comandos do projeto do chat: cada comando de shell do
 * agente passa por ela, e o que o turno ainda segura nela (um comando que o harness deixou rodando)
 * sai quando ele acaba. Sem projeto, ou sem a fila, o turno roda como veio.
 */
export class ConverseService {
  constructor(
    private readonly runtimes: RuntimeService,
    private readonly gates?: GateService,
  ) {}

  async execute(run: {
    readonly provider: Provider;
    readonly project: string | undefined;
    readonly account: AccountEnvironment;
    readonly turn: Turn;
    readonly emit: (event: TurnEvent) => void;
  }): Promise<Result<TurnOutcome, AppError>> {
    const harness = this.runtimes.execute(run.provider);
    if (!harness)
      return fail({
        code: 'unknown-harness',
        message: `Nenhum harness registrado tem o id ${run.provider}.`,
      });
    const commands = this.gates?.execute(run.project);
    if (commands === undefined) return harness.converse(run.account, run.turn, run.emit);
    try {
      return await harness.converse(
        run.account,
        { ...run.turn, commands: commands.gate },
        run.emit,
      );
    } finally {
      commands.close();
    }
  }
}
