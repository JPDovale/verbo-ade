import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Launch, Reply } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { RoundsService } from './rounds.service';

type Begun = Result<Promise<Result<Reply, AppError>>, AppError>;
type Start = () => Promise<Begun>;
/** Quem chama o agente (uma delegação ou um gatilho), um turno retomado ou uma mensagem da pessoa. */
type Entry = { readonly caller: string } | 'recover' | 'send';
type EvaluationService = Pick<RoundsService, 'execute'>;
type ChatsRepository = Pick<TranscriptsRepository, 'read'>;

/**
 * O limite de uma chamada de agente: do primeiro turno até o resultado dos evals. A chamada de quem
 * delega (ou de um gatilho) segue pelas rodadas dos evals; a mensagem da pessoa, não. Um turno
 * retomado depois de o servidor cair volta às rodadas quando o chat é de um agente delegado.
 */
export class TaskService {
  constructor(
    private readonly rounds: EvaluationService,
    private readonly chats: ChatsRepository,
  ) {}

  async execute(id: string, first: Start, launch: Launch, entry: Entry): Promise<Begun> {
    const started = await first();
    if (!started.ok || !this.evaluates(id, entry)) return started;
    return ok(this.rounds.execute(id, started.value, launch));
  }

  private evaluates(id: string, entry: Entry): boolean {
    if (entry === 'send') return false;
    if (entry !== 'recover') return true;
    const chat = this.chats.read(id);
    return chat.ok && chat.value.parent !== undefined;
  }
}
