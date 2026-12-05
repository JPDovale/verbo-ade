import type { AppError } from '../../../../shared/kernel/error';
import { openedPull, showsPull } from '../../../../shared/kernel/opened';
import type { Result } from '../../../../shared/kernel/result';
import type { Chat, TurnEvent } from '../../../../shared/schemas/chat.schema';
import type { LinkService } from '../../metrics/services/link.service';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { Entry, Recorded, RecordService } from './record.service';

/** Quem grava no histórico: o que este serviço acompanha. */
type HistoryService = Pick<RecordService, 'execute'>;

/** Quem liga o PR à conversa, à execução em andamento e à tarefa dela, nas métricas. */
type PullLinkService = Pick<LinkService, 'execute'>;

type Done = Extract<TurnEvent, { type: 'result' }>;

/**
 * Grava no histórico como o `RecordService` e acompanha o que os comandos do agente abrem: um
 * `gh pr create` no shell (fora da ferramenta `open_pull_request`) que deu certo liga o PR à conversa,
 * como aberto pelo agente, e ele conta nas métricas da tarefa (de iteração ou de fluxo) como se a
 * ferramenta o tivesse aberto. O comando é lido do histórico só quando a saída mostra um PR. O que
 * não dá para ligar não muda o turno: o PR fica para a varredura da próxima subida.
 */
export class SpotService {
  constructor(
    private readonly record: HistoryService,
    private readonly transcripts: TranscriptsRepository,
    private readonly links: PullLinkService,
  ) {}

  execute(chat: Chat, entry: Entry): Result<Recorded, AppError> {
    const recorded = this.record.execute(chat, entry);
    if (recorded.ok && entry.kind === 'event' && entry.event.type === 'result')
      this.spot(chat, entry.event);
    return recorded;
  }

  private spot(chat: Chat, done: Done): void {
    const { project } = chat;
    const output = `${done.summary}\n${done.output}`;
    if (project === undefined || !done.ok || !showsPull(output)) return;
    const events = this.transcripts.lastTurn(chat);
    const asked = events.ok
      ? events.value.findLast((event) => event.type === 'tool' && event.call === done.call)
      : undefined;
    if (asked?.type !== 'tool') return;
    const url = openedPull(asked.input, output);
    if (url !== undefined) this.links.execute({ chat: chat.id, project, url, openedByAgent: true });
  }
}
