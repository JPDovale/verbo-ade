import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Chat, ImageInput, TurnEvent } from '../../../../shared/schemas/chat.schema';
import type { RuntimeService } from '../../connections/services/runtime.service';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { RecordService } from './record.service';
import type { ResolveService, Target } from './resolve.service';

export interface Message {
  readonly id: string;
  readonly text: string;
  readonly images: readonly ImageInput[];
}

/**
 * Manda uma mensagem e espera o turno inteiro. Todo evento passa pelo `RecordService` assim que o
 * provedor o emite: o histórico em disco é a conversa, e é dele que a tela lê enquanto o turno roda.
 */
export class SendService {
  constructor(
    private readonly resolve: ResolveService,
    private readonly record: RecordService,
    private readonly runtimes: RuntimeService,
    private readonly turns: TurnsRepository,
  ) {}

  async execute(message: Message): Promise<Result<{ id: string; ok: boolean }, AppError>> {
    if (message.text.trim() === '' && message.images.length === 0)
      return fail({ code: 'empty-message', message: 'Escreva uma mensagem ou anexe uma imagem.' });
    const target = this.resolve.execute(message.id);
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
    { chat, account }: Target,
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
        onStop: (stop) => this.turns.bind(chat.id, stop),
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
