import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { Chat, Turn, TurnEvent, TurnOutcome } from '../../../../shared/schemas/chat.schema';
import type {
  AccountEnvironment,
  Connection,
  Provider,
} from '../../../../shared/schemas/connection.schema';
import type { GatePort } from '../../commands/public.port';
import type { RuntimePort } from '../../connections/public.port';
import type { TokensPort } from '../../tokens/public.port';

/** De quem é o turno: o chat e a conta que roda, para o consumo ir ao uso de tokens da máquina. */
interface Owner {
  readonly chat: Chat;
  readonly connection: Connection;
}

/**
 * Um turno no harness da conta, com a fila de comandos do projeto do chat: cada comando de shell do
 * agente passa por ela, e o que o turno ainda segura nela (um comando que o harness deixou rodando)
 * sai quando ele acaba. Sem projeto, ou sem a fila, o turno roda como veio. O consumo que o harness
 * informa vai, com o dono do turno, para o uso de tokens da máquina.
 */
export class ConverseService {
  constructor(
    private readonly runtimes: RuntimePort,
    private readonly gates?: GatePort,
    private readonly usage?: TokensPort,
  ) {}

  async execute(run: {
    readonly provider: Provider;
    readonly project: string | undefined;
    readonly account: AccountEnvironment;
    readonly turn: Turn;
    readonly emit: (event: TurnEvent) => void;
    readonly owner?: Owner;
  }): Promise<Result<TurnOutcome, AppError>> {
    const harness = this.runtimes.execute(run.provider);
    if (!harness)
      return fail({
        code: 'unknown-harness',
        message: `Nenhum harness registrado tem o id ${run.provider}.`,
      });
    const turn = this.measured(run.turn, run.owner);
    const commands = this.gates?.execute(run.project);
    if (commands === undefined) return harness.converse(run.account, turn, run.emit);
    try {
      return await harness.converse(run.account, { ...turn, commands: commands.gate }, run.emit);
    } finally {
      commands.close();
    }
  }

  /** O turno com o consumo também indo ao uso de tokens (sem dono ou sem o uso, como veio). */
  private measured(turn: Turn, owner: Owner | undefined): Turn {
    const { usage } = this;
    if (usage === undefined || owner === undefined) return turn;
    return {
      ...turn,
      onTokens: (tokens) => {
        turn.onTokens?.(tokens);
        usage.execute(owner.chat, owner.connection, tokens);
      },
    };
  }
}
