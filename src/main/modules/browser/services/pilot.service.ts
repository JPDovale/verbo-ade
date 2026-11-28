import { browserContract } from '../../../../shared/contracts/browser.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import {
  browserCommandSchema,
  type BrowserCommand,
} from '../../../../shared/schemas/browser.schema';
import type { BrowserProvider } from '../../../shared/providers/browser/browser.provider';
import type { LinkProvider } from '../../../shared/providers/link/link.provider';
import type { TimerProvider } from '../../../shared/providers/timer/timer.provider';

/** Quanto esperar para perguntar de novo, quando o servidor não atende. */
const RETRY_MS = 2_000;

/** O que uma rodada do piloto fez: atendeu um pedido, esperou à toa ou não achou o servidor. */
export type Round = 'served' | 'idle' | 'offline';

/**
 * Uma rodada do piloto do navegador: a interface se oferece ao servidor e espera o próximo pedido
 * de um agente (a espera longa); com um, o atende no navegador embutido sem esperar o fim (outros
 * pedidos podem chegar enquanto isso) e devolve a resposta ao servidor. Sem servidor, espera um
 * pouco antes da próxima rodada. A montagem roda uma rodada atrás da outra.
 */
export class PilotService {
  constructor(
    private readonly link: LinkProvider,
    private readonly browser: BrowserProvider,
    private readonly timer: TimerProvider,
  ) {}

  async execute(
    pilot: string,
    served?: (done: Promise<void>) => void,
  ): Promise<Result<Round, AppError>> {
    const asked = await this.link.call(browserContract.wait.channel, { pilot });
    const command = asked.ok ? browserCommandSchema.nullable().safeParse(asked.value) : undefined;
    if (!command?.success) {
      await this.timer.sleep(RETRY_MS);
      return ok('offline');
    }
    if (command.data === null) return ok('idle');
    const done = this.serve(command.data);
    served?.(done);
    return ok('served');
  }

  private async serve(command: BrowserCommand): Promise<void> {
    const done = await this.browser.perform(command);
    const reply = done.ok ? done.value : { text: `O navegador falhou: ${done.error.message}` };
    await this.link.call(browserContract.answer.channel, { id: command.id, reply });
  }
}
