import { background } from '../../../../shared/kernel/background';
import { thrown } from '../../../../shared/kernel/log';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { opensTurn, type Chat, type ChatEvent } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { RecordService } from './record.service';
import type { SendService } from './send.service';
import type { TaskService } from './task.service';

/**
 * Quantas vezes seguidas um mesmo turno é retomado. Um turno que derruba o servidor toda vez não
 * pode prender o servidor num ciclo de cair e retomar: na seguinte, ele é dado por encerrado.
 */
const MAX_RESUMES = 3;

/** O que o histórico diz do último turno: se ficou sem fim, quantas vezes já foi retomado e o texto. */
interface Pending {
  readonly resumes: number;
  readonly text: string;
}

/** O último turno, se ele ficou sem o `end` (o servidor parou no meio dele). */
function pendingOf(events: readonly ChatEvent[]): Pending | undefined {
  const start = events.findLastIndex(opensTurn);
  const end = events.findLastIndex((event) => event.type === 'end');
  const user = events[start];
  if (user?.type !== 'user' || end > start) return undefined;
  const resumes = events.slice(start).filter((event) => event.type === 'resume').length;
  return { resumes, text: user.text };
}

/** Os chats retomados agora e os dados por encerrados (retomados demais). */
export interface Recovery {
  readonly resumed: string[];
  readonly abandoned: string[];
}

/**
 * Retoma os turnos que o servidor deixou no meio: quando ele sobe (no boot, depois de cair), cada
 * chat cujo último turno não tem fim no histórico continua de onde parou, na mesma sessão do
 * provedor, sem esperar ninguém abrir a interface. Cada um roda sozinho, como um turno normal; o
 * turno retomado vezes demais é encerrado com um erro no histórico. Uma conversa arquivada não é
 * retomada nem encerrada: o turno fica como está e volta no primeiro boot depois de desarquivada.
 */
export class RecoverService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly turns: TurnsRepository,
    private readonly record: RecordService,
    private readonly send: SendService,
  ) {}

  execute(tasks?: TaskService): Result<Recovery, AppError> {
    const archive = this.transcripts.list();
    if (!archive.ok) return archive;
    const resumed: string[] = [];
    const abandoned: string[] = [];
    for (const chat of archive.value.chats) {
      if (chat.archivedAt !== undefined || this.turns.isRunning(chat.id)) continue;
      const events = this.transcripts.lastTurn(chat);
      const pending = events.ok ? pendingOf(events.value) : undefined;
      if (!pending) continue;
      if (pending.resumes >= MAX_RESUMES) {
        this.abandon(chat);
        abandoned.push(chat.id);
        continue;
      }
      // Uma retomada que lança encerra o turno com o motivo, como uma que nem começa.
      background(
        () => this.resume(chat, pending, tasks),
        (error) => this.close(chat, `Não deu para retomar o turno: ${thrown(error)}`),
      );
      resumed.push(chat.id);
    }
    return ok({ resumed, abandoned });
  }

  /**
   * Retoma o turno. Se a retomada nem começa (a conta do chat sumiu, por exemplo), o turno é
   * encerrado com o motivo: senão ele ficaria tentando de novo a cada vez que o servidor sobe. O chat
   * ocupado ou arquivado no meio do caminho fica como está.
   */
  private async resume(
    chat: Chat,
    pending: Pending,
    tasks: TaskService | undefined,
  ): Promise<void> {
    const sent = await this.send.execute(
      {
        id: chat.id,
        text: pending.text,
        images: [],
        resume: true,
      },
      tasks,
    );
    if (sent.ok || sent.error.code === 'busy' || sent.error.code === 'archived') return;
    const events = this.transcripts.lastTurn(chat);
    const now = events.ok ? pendingOf(events.value) : undefined;
    if (now?.resumes === pending.resumes)
      this.close(chat, `Não deu para retomar o turno: ${sent.error.message}`);
  }

  /** Encerra o turno com um erro: ele já foi retomado vezes demais. */
  private abandon(chat: Chat): void {
    this.close(
      chat,
      `O turno foi interrompido e retomado ${String(MAX_RESUMES)} vezes: ele foi encerrado. Mande uma mensagem para continuar.`,
    );
  }

  /** Fecha o turno no histórico com o erro (e o fim), para ele não ser retomado de novo. */
  private close(chat: Chat, message: string): void {
    this.record.execute(chat, { kind: 'event', event: { type: 'error', message } });
    this.record.execute(chat, { kind: 'end', ok: false, session: undefined });
  }
}
