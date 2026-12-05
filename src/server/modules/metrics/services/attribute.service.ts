import type {
  Execution,
  HumanInteractions,
  PendingExecution,
} from '../../../../shared/schemas/metrics.schema';
import type { RunsRepository } from '../repositories/runs.repository';

/** As interações da pessoa até agora na execução (nenhuma conhecida, nada). */
function interactionsOf({ interactionIds: ids }: PendingExecution): HumanInteractions | undefined {
  return ids === undefined
    ? undefined
    : { messages: ids.messages.length, answers: ids.answers.length };
}

/** A chamada em andamento do chat na execução (nenhuma, nada). */
function callOf({ active, execution }: PendingExecution, chat: string): number | undefined {
  const callId = active[chat];
  return callId === undefined ? undefined : execution.calls[callId - 1]?.id;
}

/** O PR ligado à chamada, com as interações da pessoa antes de ele abrir (quando conhecidas). */
function pullOf(
  url: string,
  callId: number,
  openedByAgent: boolean,
  interactions: HumanInteractions | undefined,
): Execution['pullRequests'][number] {
  return {
    url,
    callId,
    openedByAgent,
    ...(interactions === undefined ? {} : { humanInteractionsBeforeOpen: interactions }),
  };
}

/**
 * O PR na chamada em andamento do chat. O que o agente abre leva as interações da pessoa até ali
 * (congeladas na primeira vez: a confirmação de um PR já aberto pelo agente devolve as mesmas); um
 * PR só visto (não aberto pelo agente) entra uma vez, sem interações. Sem chamada em andamento, nada.
 */
export class AttributeService {
  constructor(private readonly runs: RunsRepository) {}

  execute(chat: string, url: string, openedByAgent: boolean): HumanInteractions | undefined {
    const pending = this.runs.active(chat);
    const call = pending === undefined ? undefined : callOf(pending, chat);
    if (pending === undefined || call === undefined) return undefined;
    const known = pending.execution.pullRequests.find((pull) => pull.url === url);
    if (!openedByAgent && known !== undefined) return undefined;
    if (known?.openedByAgent) return known.humanInteractionsBeforeOpen;
    const interactions = openedByAgent ? interactionsOf(pending) : undefined;
    const pull = pullOf(url, call, openedByAgent, interactions);
    if (known === undefined) pending.execution.pullRequests.push(pull);
    else Object.assign(known, pull);
    this.runs.save(pending);
    return interactions;
  }
}
