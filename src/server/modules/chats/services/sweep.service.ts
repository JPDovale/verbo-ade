import type { AppError } from '../../../../shared/kernel/error';
import { openedPull } from '../../../../shared/kernel/opened';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Chat, ChatEvent } from '../../../../shared/schemas/chat.schema';
import type { LinkService } from '../../metrics/services/link.service';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';

/** Quem liga o PR à conversa e à tarefa dela, nas métricas. */
type PullLinkService = Pick<LinkService, 'execute'>;

type Done = Extract<ChatEvent, { type: 'result' }>;

/**
 * Um comando que pode ter aberto um PR (um `create` à vista, ou um cortado no histórico, que termina
 * em `…`): só esses têm a saída inteira lida do disco.
 */
const CREATING = /\bcreate\b|…$/;

/**
 * Ao subir, procura no último turno dos chats de projeto os PRs que os agentes abriram por um comando
 * (o `gh pr create` no shell) e que não foram ligados ao chat: os de um turno que caiu no meio (os
 * dos turnos que terminaram o turno já ligou, e as subidas de antes já varreram). Só o fim do
 * histórico é lido: ele cresce sem limite. Ligar de novo um PR já ligado não muda nada. Um chat que não
 * deu para ler não impede os outros (o primeiro erro volta no fim). Devolve quantos comandos abriram
 * um PR.
 */
export class SweepService {
  constructor(
    private readonly transcripts: TranscriptsRepository,
    private readonly links: PullLinkService,
  ) {}

  execute(): Result<number, AppError> {
    const listed = this.transcripts.list();
    if (!listed.ok) return listed;
    let found = 0;
    let problem: AppError | undefined;
    for (const chat of listed.value.chats) {
      const events = chat.project === undefined ? ok([]) : this.transcripts.lastTurn(chat);
      const swept = events.ok ? this.sweep(chat, events.value) : events;
      if (swept.ok) found += swept.value;
      else problem ??= swept.error;
    }
    return problem === undefined ? ok(found) : { ok: false, error: problem };
  }

  /** Os comandos de um chat que abriram um PR, cada um ligado a ele. */
  private sweep(chat: Chat, events: readonly ChatEvent[]): Result<number, AppError> {
    const asked = new Map<string, string>();
    let found = 0;
    for (const event of events) {
      if (event.type === 'tool' && CREATING.test(event.input)) asked.set(event.call, event.input);
      if (event.type !== 'result') continue;
      const linked = this.link(chat, asked.get(event.call), event);
      if (!linked.ok) return linked;
      if (linked.value) found += 1;
    }
    return ok(found);
  }

  /** Liga ao chat o PR que o comando abriu, se abriu um (`false`: nenhum). */
  private link(chat: Chat, input: string | undefined, done: Done): Result<boolean, AppError> {
    const { project } = chat;
    if (input === undefined || !done.ok || project === undefined) return ok(false);
    const url = openedPull(input, this.outputOf(chat, done));
    if (url === undefined) return ok(false);
    const linked = this.links.execute({ chat: chat.id, project, url, openedByAgent: true });
    return linked.ok ? ok(true) : linked;
  }

  /** O resumo e a saída inteira do comando (do disco; sem ela, só o resumo). */
  private outputOf(chat: Chat, done: Done): string {
    const full =
      done.output === undefined ? undefined : this.transcripts.readText(chat.id, done.output);
    return `${done.summary}\n${full?.ok === true ? full.value : ''}`;
  }
}
