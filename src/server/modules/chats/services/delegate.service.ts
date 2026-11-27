import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Calls, Chat } from '../../../../shared/schemas/chat.schema';
import type { Room } from '../../../../shared/schemas/room.schema';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { PlansRepository } from '../../rooms/repositories/plans.repository';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { CreateService } from './create.service';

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

/**
 * A quem um agente passa partes do trabalho, pelo desenho das salas: as ligações de chamada que
 * saem dele e, na sala que ele lidera, os outros agentes dela.
 */
function calleesOf(slug: string, rooms: readonly Room[]): Set<string> {
  const callees = rooms.flatMap((room) => [
    ...room.links.filter((link) => link.kind === 'call' && link.from === slug).map((l) => l.to),
    ...(room.lead === slug ? room.members : []),
  ]);
  return new Set(callees.filter((callee) => callee !== slug));
}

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

/** O que volta ao modelo quando a tarefa segue sem ele esperar. */
function dispatched(name: string, id: string): string {
  return `Tarefa passada a ${name} (conversation: ${id}). Ele trabalha num chat próprio, na barra lateral, onde a pessoa acompanha. Não espere por ele: termine o seu turno contando à pessoa o que delegou.`;
}

/**
 * A delegação de tarefas entre agentes, cada uma num chat próprio (com o chat que delegou anotado):
 * o chat da pessoa delega a qualquer agente e segue sem esperar; um agente com uma tarefa delegada
 * passa partes dela aos agentes com quem as salas o ligam (as ligações de chamada que saem dele e,
 * na sala que ele lidera, os outros agentes), nunca a quem já está acima dele na cadeia, e espera
 * cada um, para juntar os resultados. As salas não são chamadas: são o desenho de quem chama quem.
 * Num projeto, os agentes e as salas são os da `.verbo` dele, e a tarefa delegada fica no projeto.
 */
export class DelegateService {
  constructor(
    private readonly definitions: DefinitionsRepository,
    private readonly plans: PlansRepository,
    private readonly create: CreateService,
    private readonly transcripts: TranscriptsRepository,
  ) {}

  /** A quem o chat delega e como (nada numa sala, que o líder conduz, ou sem ninguém a chamar). */
  execute(chat: Chat, launch: Launch): Result<Calls | null, AppError> {
    if (chat.subject?.kind === 'room') return ok(null);
    const agents = this.callable(chat);
    if (!agents.ok || agents.value.length === 0) return agents.ok ? ok(null) : agents;
    const waits = chat.parent !== undefined;
    return ok({
      description: callsDescription(agents.value, waits),
      start: async ({ agent, task, conversation }) => {
        const known = agents.value.find((candidate) => candidate.slug === agent);
        if (!known) return `Nenhum agente ${agent}: veja os agentes na descrição.`;
        const id =
          conversation === undefined
            ? this.opened(chat, known)
            : this.continued(chat, known, conversation);
        if (!id.ok) return id.error.message;
        const begun = launch(id.value, task);
        if (!begun.ok) return `${known.name} não recebeu a tarefa: ${begun.error.message}`;
        if (waits) return told(known.name, id.value, await begun.value);
        return dispatched(known.name, id.value);
      },
    });
  }

  /**
   * A quem o chat delega: o chat da pessoa, a qualquer agente (menos o dele); um agente com uma
   * tarefa delegada, aos agentes com quem as salas o ligam, menos os que já estão na cadeia.
   */
  private callable(chat: Chat): Result<Agent[], AppError> {
    const library = this.definitions.list(chat.project);
    if (!library.ok) return library;
    const own = chat.subject?.slug;
    const agents = library.value.agents.filter((agent) => agent.slug !== own);
    if (chat.parent === undefined || own === undefined) return ok(agents);
    const plans = this.plans.list(chat.project);
    if (!plans.ok) return plans;
    const callees = calleesOf(own, plans.value.rooms);
    const chain = this.chainOf(chat);
    return ok(agents.filter((agent) => callees.has(agent.slug) && !chain.has(agent.slug)));
  }

  /** Os agentes acima do chat na cadeia de quem delegou (os chats que não se leem param a subida). */
  private chainOf(chat: Chat): Set<string> {
    const chain = new Set<string>();
    const seen = new Set<string>([chat.id]);
    let parent = chat.parent;
    while (parent !== undefined && !seen.has(parent)) {
      seen.add(parent);
      const above = this.transcripts.read(parent);
      if (!above.ok) break;
      if (above.value.subject?.kind === 'agent') chain.add(above.value.subject.slug);
      parent = above.value.parent;
    }
    return chain;
  }

  /** Um chat novo do agente, com a tarefa delegada por este. */
  private opened(chat: Chat, agent: Agent): Result<string, AppError> {
    const created = this.create.execute({
      subject: { kind: 'agent', slug: agent.slug },
      parent: chat.id,
      project: chat.project,
    });
    if (!created.ok)
      return fail({
        code: created.error.code,
        message: `${agent.name} não recebeu a tarefa: ${created.error.message}`,
      });
    return ok(created.value.id);
  }

  /** O chat a continuar, se é um que este chat abriu com o agente. */
  private continued(chat: Chat, agent: Agent, conversation: string): Result<string, AppError> {
    const child = this.transcripts.read(conversation);
    const ours =
      child.ok &&
      child.value.parent === chat.id &&
      child.value.subject?.kind === 'agent' &&
      child.value.subject.slug === agent.slug;
    if (ours) return ok(conversation);
    return fail({
      code: 'wrong-conversation',
      message: `A conversa ${conversation} não é uma que você abriu com ${agent.name}: chame sem \`conversation\` para abrir uma nova.`,
    });
  }
}
