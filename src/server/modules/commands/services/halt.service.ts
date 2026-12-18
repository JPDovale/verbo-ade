import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { BackgroundCommand } from '../../../../shared/schemas/command.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { BackgroundRepository } from '../repositories/background.repository';

/** Quem pede para parar, e de que chat (o agente só para os da própria conversa). */
export type Stopper =
  | { readonly by: 'agent'; readonly chat: string }
  | { readonly by: 'person'; readonly chat?: undefined };

/**
 * Para um comando em background (o grupo de processos inteiro: pede, e força se não sair) e devolve
 * o estado final, parado por quem pediu. Um que já terminou volta como está, sem erro; o agente só
 * para os comandos da própria conversa.
 */
export class HaltService {
  constructor(
    private readonly background: BackgroundRepository,
    private readonly clock: ClockProvider,
  ) {}

  async execute(id: string, stopper: Stopper): Promise<Result<BackgroundCommand, AppError>> {
    const command = this.background.find(id);
    if (command === undefined)
      return fail({
        code: 'not-found',
        message: `Nenhum comando em background ${id} nesta máquina.`,
      });
    if (stopper.chat !== undefined && command.chat !== stopper.chat)
      return fail({ code: 'foreign', message: `${id} não é um comando desta conversa.` });
    const process = this.background.running(id);
    if (process === undefined) return ok(command);
    this.background.stopping(id, stopper.by);
    await process.stop();
    const now = this.clock.now();
    if (!now.ok) return now;
    return ok(this.background.finish(id, null, now.value) ?? command);
  }
}
