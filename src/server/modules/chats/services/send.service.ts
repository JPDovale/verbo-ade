import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import type { Chat, ImageInput, TurnEvent } from '../../../../shared/schemas/chat.schema';
import type { RuntimeService } from '../../connections/services/runtime.service';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { BriefService, Briefed } from './brief.service';
import type { RecordService } from './record.service';

export interface Message {
  readonly id: string;
  readonly text: string;
  readonly images: readonly ImageInput[];
  /** Como o chat passa a rodar a partir desta mensagem (sem ele, como já rodava). */
  readonly runtime?: Runtime | undefined;
  /** A conta do chat a partir desta mensagem (do provedor do runtime). */
  readonly connection?: string | undefined;
}

/**
 * Manda uma mensagem e espera o turno inteiro; com um runtime (e uma conta), o chat passa a rodar
 * assim antes. O turno usa todos os servidores MCP da conta. Todo evento passa pelo `RecordService`
 * assim que o provedor o emite: o histórico em disco é a conversa, e é dele que a tela lê enquanto o
 * turno roda. Um pedido do provedor (uma permissão, perguntas) espera a pessoa responder, e o pedido
 * com a resposta também vai para o histórico. O turno leva o que o `BriefService` diz: os MCPs e,
 * com um agente ou uma sala, o prompt, o fluxo da sala e os agentes que o líder chama; num chat
 * livre, as conversas que ele abre com os agentes e as salas, cada uma rodando sozinha no seu chat.
 */
export class SendService {
  constructor(
    private readonly brief: BriefService,
    private readonly record: RecordService,
    private readonly runtimes: RuntimeService,
    private readonly turns: TurnsRepository,
  ) {}

  async execute(message: Message): Promise<Result<{ id: string; ok: boolean }, AppError>> {
    if (message.text.trim() === '' && message.images.length === 0)
      return fail({ code: 'empty-message', message: 'Escreva uma mensagem ou anexe uma imagem.' });
    if (this.turns.isRunning(message.id))
      return fail({
        code: 'busy',
        message: 'Este chat já está respondendo: espere ou interrompa.',
      });
    const change =
      message.runtime === undefined
        ? undefined
        : { runtime: message.runtime, connection: message.connection };
    const launch = (id: string, text: string): void => {
      void this.execute({ id, text, images: [] });
    };
    const target = this.brief.execute(message.id, change, launch);
    if (!target.ok) return target;
    if (!this.turns.start(message.id))
      return fail({
        code: 'busy',
        message: 'Este chat já está respondendo: espere ou interrompa.',
      });
    const result = await this.run(target.value, message);
    this.turns.finish(message.id);
    return result;
  }

  private async run(
    { chat, account, brief }: Briefed,
    message: Message,
  ): Promise<Result<{ id: string; ok: boolean }, AppError>> {
    const opened = this.record.execute(chat, {
      kind: 'user',
      text: message.text,
      images: message.images,
    });
    if (!opened.ok) return opened;
    const current: Chat = opened.value.chat;
    let broken: AppError | undefined;
    const emit = (event: TurnEvent): void => {
      if (event.type === 'partial')
        return this.turns.arrive(chat.id, { kind: event.kind, text: event.text });
      if (event.type === 'text' || event.type === 'reasoning') this.turns.arrive(chat.id, null);
      const recorded = this.record.execute(current, { kind: 'event', event });
      if (!recorded.ok) broken ??= recorded.error;
    };
    const outcome = await this.runtimes.execute(chat.runtime.provider).converse(
      account.environment,
      {
        prompt: message.text,
        images: opened.value.images,
        cwd: account.workspace,
        runtime: chat.runtime,
        session: chat.session,
        ...brief,
        onStop: (stop) => this.turns.bind(chat.id, stop),
        ask: async (request) => {
          const answer = await this.turns.ask(chat.id, request);
          emit({ type: 'ask', ask: request, answer });
          return answer;
        },
      },
      emit,
    );
    if (!outcome.ok) emit({ type: 'error', message: outcome.error.message });
    const succeeded = outcome.ok && outcome.value.ok && broken === undefined;
    const session = outcome.ok ? outcome.value.session : undefined;
    const ended = this.record.execute(current, { kind: 'end', ok: succeeded, session });
    if (!ended.ok) return ended;
    return broken === undefined ? ok({ id: chat.id, ok: succeeded }) : fail(broken);
  }
}
