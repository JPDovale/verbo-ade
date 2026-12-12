import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { ImageInput } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { RecordService } from './record.service';

/** Quem grava no histórico (o `RecordService`, ou quem o acompanha, como o `SpotService`). */
type HistoryService = Pick<RecordService, 'execute'>;

/** O que a pessoa manda ao turno que está rodando. */
export interface Steering {
  readonly id: string;
  readonly text: string;
  readonly images: readonly ImageInput[];
}

const IDLE = {
  code: 'not-running',
  message: 'Nenhum turno está rodando neste chat: mande a mensagem normalmente.',
};

const UNSTEERABLE = {
  code: 'not-steerable',
  message: 'Este turno não aceita mensagens no meio: espere ele terminar ou interrompa.',
};

const ARCHIVED = {
  code: 'archived',
  message:
    'Esta conversa está arquivada: desarquive-a para continuar, ou comece uma conversa nova.',
};

/**
 * Leva uma mensagem da pessoa ao turno que está rodando, sem esperar ele terminar: ela entra no
 * histórico do turno (com as imagens, gravadas em `attachments/`) e vai ao provedor, que a entrega ao
 * agente entre um passo e outro. Quando o provedor não a aceita (o turno já terminava), o histórico
 * diz que ela não chegou.
 */
export class SteerService {
  constructor(
    private readonly turns: TurnsRepository,
    private readonly transcripts: TranscriptsRepository,
    private readonly record: HistoryService,
  ) {}

  async execute(message: Steering): Promise<Result<{ id: string }, AppError>> {
    if (message.text.trim() === '' && message.images.length === 0)
      return fail({ code: 'empty-message', message: 'Escreva uma mensagem ou anexe uma imagem.' });
    if (!this.turns.isRunning(message.id)) return fail(IDLE);
    const steer = this.turns.steerOf(message.id);
    if (steer === undefined) return fail(UNSTEERABLE);
    const chat = this.transcripts.read(message.id);
    if (!chat.ok) return chat;
    if (chat.value.archivedAt !== undefined) return fail(ARCHIVED);
    const { text, images } = message;
    const opened = this.record.execute(chat.value, { kind: 'user', text, images, steered: true });
    if (!opened.ok) return opened;
    const steered = await steer({ text, images: opened.value.images });
    if (steered.ok) return ok({ id: message.id });
    const event = {
      type: 'error' as const,
      message: `A mensagem não chegou ao agente: ${steered.error.message}`,
    };
    this.record.execute(opened.value.chat, { kind: 'event', event });
    return steered;
  }
}
