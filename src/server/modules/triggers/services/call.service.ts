import { thrown } from '../../../../shared/kernel/log';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { StateRepository } from '../repositories/state.repository';
import type { SendPort, TaskPort } from '../../chats/public.port';

/**
 * Manda a chamada do gatilho ao chat de uma execução e espera o turno: ele roda como uma tarefa de
 * fluxo (as métricas e os evals do agente contam). Um envio que falha fica escrito na execução.
 */
export class CallService {
  constructor(
    private readonly send: SendPort,
    private readonly state: StateRepository,
    private readonly tasks?: TaskPort,
  ) {}

  async execute(
    project: string,
    slug: string,
    chat: string,
    text: string,
  ): Promise<Result<{ id: string; ok: boolean }, AppError>> {
    const sent = await this.sent(chat, text);
    if (!sent.ok) this.state.fault(project, slug, chat, sent.error.message);
    return sent;
  }

  /** A mensagem ao chat; uma exceção no caminho vira o erro da chamada (que o estado do gatilho guarda). */
  private async sent(
    chat: string,
    text: string,
  ): Promise<Result<{ id: string; ok: boolean }, AppError>> {
    try {
      return await this.send.execute({ id: chat, text, images: [], flow: true }, this.tasks);
    } catch (error) {
      return fail({ code: 'internal', message: `A chamada lançou: ${thrown(error)}` });
    }
  }
}
