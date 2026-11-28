import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Calls, Chat, Worktree } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { Child, HandoffService } from './handoff.service';
import type { ReachService } from './reach.service';

/** Como terminou o turno de um chat: se deu certo e o que ele respondeu (ou o erro). */
export interface Reply {
  readonly ok: boolean;
  readonly text: string;
}

/**
 * Manda a mensagem a um chat: o que impede o turno de começar volta logo; o turno é a promessa,
 * com a resposta.
 */
export type Launch = (
  id: string,
  text: string,
) => Result<Promise<Result<Reply, AppError>>, AppError>;

/** A quem o chat delega, uma linha cada. */
function describeAgents(agents: readonly Agent[]): string {
  return agents
    .map(({ slug, name, description }) => {
      const what = description.trim() === '' ? '' : ` — ${description.trim()}`;
      return `- \`${slug}\`: ${name}${what}`;
    })
    .join('\n');
}

/** O que a ferramenta de delegar diz ao modelo: o que ela faz, se ele espera e a quem. */
function callsDescription(agents: readonly Agent[], waits: boolean): string {
  const how = waits
    ? 'Passa uma parte do seu trabalho a um agente e espera ele terminar: a resposta dele volta aqui para você continuar com ela. Delegue o que é do papel de outro agente (pelo que cada um faz, na lista abaixo) e junte os resultados na sua resposta.'
    : 'Passa uma tarefa a um agente do Verbo ADE. O agente trabalha sozinho, num chat próprio que aparece na barra lateral, onde a pessoa acompanha; você não espera por ele. Delegue quando a tarefa (ou uma parte dela) é do papel de um agente, pelo que cada um faz na lista abaixo, ou quando a pessoa pedir. Um agente que coordena outros reparte o trabalho com eles do jeito dele.';
  return [
    how,
    'O agente não vê esta conversa: escreva a tarefa completa, com todo o contexto de que ele precisa. Para mandar mais uma mensagem a um agente que você já chamou, passe em `conversation` o id que a chamada deu.',
    `Agentes (agent):\n${describeAgents(agents)}`,
  ].join('\n\n');
}

/** O que volta ao modelo depois que o agente responde (ou falha). */
function told(name: string, id: string, reply: Result<Reply, AppError>): string {
  if (!reply.ok) return `${name} não respondeu: ${reply.error.message}`;
  const text = reply.value.text.trim();
  if (!reply.value.ok)
    return `${name} terminou com erro (conversation: ${id})${text === '' ? '.' : `: ${text}`}`;
  if (text === '') return `${name} terminou sem responder nada (conversation: ${id}).`;
  return `${name} respondeu (conversation: ${id}):\n\n${text}`;
}

/** Onde a tarefa trabalha, para contar ao modelo (nada fora de um projeto). */
function whereOf(worktree: Worktree | null): string {
  if (worktree === null) return '';
  return ` numa cópia de trabalho só desta tarefa, na branch ${worktree.branch} (saída de ${worktree.from}), e`;
}

/** O que volta ao modelo quando a tarefa segue sem ele esperar. */
function dispatched(name: string, id: string, worktree: Worktree | null): string {
  return `Tarefa passada a ${name} (conversation: ${id}). Ele trabalha${whereOf(worktree)} num chat próprio, na barra lateral, onde a pessoa acompanha. Não espere por ele: termine o seu turno contando à pessoa o que delegou.`;
}

/**
 * A delegação de tarefas entre agentes, cada uma num chat próprio (com o chat que delegou anotado):
 * o chat da pessoa delega a qualquer agente e segue sem esperar; um agente com uma tarefa delegada
 * passa partes dela aos agentes com quem as salas o ligam (as ligações de chamada que saem dele e,
 * na sala que ele lidera, os outros agentes), nunca a quem já está acima dele na cadeia, e espera
 * cada um, para juntar os resultados. As salas não são chamadas: são o desenho de quem chama quem.
 * Num projeto, os agentes e as salas são os da `.verbo` dele, e a tarefa delegada fica no projeto:
 * a que a pessoa delega ganha uma cópia de trabalho só dela (uma worktree numa branch nova, saída da
 * base), e os agentes que trabalham nela, chamados por quem a recebeu, trabalham na mesma cópia.
 */
export class DelegateService {
  constructor(
    private readonly reach: ReachService,
    private readonly handoff: HandoffService,
    private readonly transcripts: TranscriptsRepository,
  ) {}

  /** A quem o chat delega e como (nada numa sala, que o líder conduz, ou sem ninguém a chamar). */
  execute(chat: Chat, launch: Launch): Result<Calls | null, AppError> {
    if (chat.subject?.kind === 'room') return ok(null);
    const agents = this.reach.execute(chat);
    if (!agents.ok || agents.value.length === 0) return agents.ok ? ok(null) : agents;
    const waits = chat.parent !== undefined;
    return ok({
      description: callsDescription(agents.value, waits),
      start: async ({ agent, task, conversation }) => {
        const known = agents.value.find((candidate) => candidate.slug === agent);
        if (!known) return `Nenhum agente ${agent}: veja os agentes na descrição.`;
        const child =
          conversation === undefined
            ? this.handoff.execute(chat, known, task)
            : this.continued(chat, known, conversation);
        if (!child.ok) return child.error.message;
        const { id, worktree } = child.value;
        const begun = launch(id, task);
        if (!begun.ok) return `${known.name} não recebeu a tarefa: ${begun.error.message}`;
        if (waits) return told(known.name, id, await begun.value);
        return dispatched(known.name, id, worktree);
      },
    });
  }

  /** O chat a continuar, se é um que este chat abriu com o agente. */
  private continued(chat: Chat, agent: Agent, conversation: string): Result<Child, AppError> {
    const child = this.transcripts.read(conversation);
    const ours =
      child.ok &&
      child.value.parent === chat.id &&
      child.value.subject?.kind === 'agent' &&
      child.value.subject.slug === agent.slug;
    if (ours) return ok({ id: conversation, worktree: child.value.worktree ?? null });
    return fail({
      code: 'wrong-conversation',
      message: `A conversa ${conversation} não é uma que você abriu com ${agent.name}: chame sem \`conversation\` para abrir uma nova.`,
    });
  }
}
