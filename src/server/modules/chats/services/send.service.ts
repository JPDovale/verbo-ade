import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Launch, Reply } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { BriefService } from './brief.service';
import type { OccupyService } from './occupy.service';
import type { TaskService } from './task.service';
import type { Message, TurnService } from './turn.service';

/** Como o turno começa: retomado, uma tarefa nova (de um gatilho) ou uma mensagem da pessoa. */
function entryOf(message: Message): Parameters<TaskService['execute']>[3] {
  if (message.resume) return 'recover';
  return message.flow ? { caller: message.id } : 'send';
}

const BUSY = { code: 'busy', message: 'Este chat já está respondendo: espere ou interrompa.' };

const ARCHIVED = {
  code: 'archived',
  message:
    'Esta conversa está arquivada: desarquive-a para continuar, ou comece uma conversa nova.',
};

/** Os chats que o envio consulta: os turnos em andamento e o que está gravado (só a leitura). */
interface ChatsPort {
  readonly turns: TurnsRepository;
  readonly transcripts: Pick<TranscriptsRepository, 'read'>;
}

/**
 * Manda uma mensagem e espera o turno inteiro; com um runtime (e uma conta), o chat passa a rodar
 * assim antes. O turno usa todos os servidores MCP da conta. Todo evento passa pelo `RecordService`
 * assim que o provedor o emite: o histórico em disco é a conversa, e é dele que a tela lê enquanto o
 * turno roda. Um pedido do provedor (uma permissão, perguntas) espera a pessoa responder, e o pedido
 * com a resposta também vai para o histórico. O turno leva o que o `BriefService` diz: os MCPs e,
 * com um agente ou uma sala, o prompt, o fluxo da sala e os agentes que o líder chama; num chat
 * livre, os agentes a quem ele delega: cada tarefa roda no chat próprio do agente. Uma conversa
 * arquivada não começa nem retoma turno, venha de quem vier: só desarquivar volta a permitir.
 */
export class SendService {
  constructor(
    private readonly brief: BriefService,
    private readonly chats: ChatsPort,
    private readonly occupy: OccupyService,
    private readonly turn: TurnService,
  ) {}

  async execute(
    message: Message,
    tasks?: TaskService,
  ): Promise<Result<{ id: string; ok: boolean }, AppError>> {
    const launch: Launch = (id, text) => this.begin({ id, text, images: [] });
    const start = () => this.begin(message);
    const begun = await (tasks?.execute(message.id, start, launch, entryOf(message)) ?? start());
    if (!begun.ok) return begun;
    const sent = await begun.value;
    return sent.ok ? ok({ id: message.id, ok: sent.value.ok }) : sent;
  }

  /**
   * Confere a mensagem e começa o turno: o que impede de começar volta logo; o turno é a promessa,
   * com o que ele respondeu por último (ou o erro).
   */
  private async begin(
    message: Message,
  ): Promise<Result<Promise<Result<Reply, AppError>>, AppError>> {
    if (!message.resume && message.text.trim() === '' && message.images.length === 0)
      return fail({ code: 'empty-message', message: 'Escreva uma mensagem ou anexe uma imagem.' });
    if (this.archived(message.id)) return fail(ARCHIVED);
    // O chat fica ocupado já, antes de o brief ler o git: outra mensagem no meio recebe `busy`.
    if (!this.occupy.execute(message.id)) return fail(BUSY);
    const change =
      message.runtime === undefined
        ? undefined
        : { runtime: message.runtime, connection: message.connection };
    const launch: Launch = (id, text) => this.begin({ id, text, images: [] });
    const target = await this.brief.execute(message.id, change, launch);
    if (!target.ok) {
      this.chats.turns.release(message.id);
      return target;
    }
    return ok(
      this.turn.execute(target.value, message).finally(() => this.chats.turns.finish(message.id)),
    );
  }

  /** O chat está arquivado; um que não se lê segue, e o brief diz o que houve. */
  private archived(id: string): boolean {
    const chat = this.chats.transcripts.read(id);
    return chat.ok && chat.value.archivedAt !== undefined;
  }
}
