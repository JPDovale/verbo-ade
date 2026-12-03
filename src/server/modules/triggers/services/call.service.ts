import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { SendService } from '../../chats/services/send.service';
import type { TaskService } from '../../chats/services/task.service';
import type { StateRepository } from '../repositories/state.repository';

/**
 * Manda a chamada do gatilho ao chat de uma execução e espera o turno: ele roda como uma tarefa de
 * fluxo (as métricas e os evals do agente contam). Um envio que falha fica escrito na execução.
 */
export class CallService {
  constructor(
    private readonly send: SendService,
    private readonly state: StateRepository,
    private readonly tasks?: TaskService,
  ) {}

  async execute(
    project: string,
    slug: string,
    chat: string,
    text: string,
  ): Promise<Result<{ id: string; ok: boolean }, AppError>> {
    const sent = await this.send.execute({ id: chat, text, images: [], flow: true }, this.tasks);
    if (!sent.ok) this.state.fault(project, slug, chat, sent.error.message);
    return sent;
  }
}
