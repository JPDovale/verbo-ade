import { browserContract, browserEvents } from '../../../../shared/contracts/browser.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { tolerate } from '../../../../shared/kernel/tolerant';
import type { BrowserProvider } from '../../../shared/providers/browser/browser.provider';
import type { LinkProvider } from '../../../shared/providers/link/link.provider';

/** O que o piloto fez com um aviso: atendeu o pedido, ou o aviso não era para ele. */
export type Round = 'served' | 'ignored';

/**
 * O piloto do navegador: o servidor manda cada pedido de um agente pelo evento `browser:command`, à
 * interface que se apresentou como piloto; a desta janela (`pilot`) o atende no navegador embutido e
 * devolve a resposta ao servidor (`answer`). Um aviso que não se lê, ou que é para outra interface,
 * fica de lado.
 */
export class PilotService {
  constructor(
    private readonly link: LinkProvider,
    private readonly browser: BrowserProvider,
  ) {}

  async execute(pilot: string, data: unknown): Promise<Result<Round, AppError>> {
    const asked = tolerate(browserEvents.command.data, data);
    if (!asked.success || asked.data.pilot !== pilot) return ok('ignored');
    const { command } = asked.data;
    const done = await this.browser.perform(command);
    const reply = done.ok ? done.value : { text: `O navegador falhou: ${done.error.message}` };
    await this.link.call(browserContract.answer.channel, { id: command.id, reply });
    return ok('served');
  }
}
