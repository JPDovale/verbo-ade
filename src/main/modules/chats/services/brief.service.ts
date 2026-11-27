import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Calls, Chat, Subject, Turn } from '../../../../shared/schemas/chat.schema';
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import type { Link, Room } from '../../../../shared/schemas/room.schema';
import type { DefinitionsRepository } from '../../agents/repositories/definitions.repository';
import type { PlansRepository } from '../../rooms/repositories/plans.repository';
import type { CreateService } from './create.service';
import type { ResolveService, Target } from './resolve.service';
import type { Retarget } from './retarget.service';

/**
 * O que um turno leva além da mensagem: os MCPs que ele pode usar, as instruções (o prompt do
 * agente, ou o do líder com o fluxo da sala), os agentes que o líder chama e, num chat livre, as
 * conversas que ele abre com os agentes e as salas.
 */
type Brief = Pick<Turn, 'mcp' | 'instructions' | 'crew' | 'calls'>;

/** Um chat pronto para o turno: ele, a conta e o que o turno leva. */
export interface Briefed extends Target {
  readonly brief: Brief;
}

/** Roda a primeira mensagem numa conversa que acabou de abrir, sem esperar. */
export type Launch = (id: string, text: string) => void;

/** Com quem um chat livre abre conversas: o assunto, o nome e o que faz. */
interface Callable {
  readonly subject: Subject;
  readonly name: string;
  readonly description: string;
}

/** O provedor que delega (chama outros agentes e abre conversas): o Claude Code. */
const DELEGATES = 'claude-code';

/** Os servidores da conta que o agente recebeu (sem a lista, nenhum). */
function accessible(agent: Agent, mcp: readonly McpServer[]): McpServer[] {
  const granted = new Set((agent.mcp ?? []).map((access) => access.server));
  return mcp.filter((server) => granted.has(server.name));
}

/** O nome de um agente da sala pelo slug (o slug, se ele não estiver entre os lidos). */
function nameOf(agents: readonly Agent[], slug: string): string {
  return agents.find((agent) => agent.slug === slug)?.name ?? slug;
}

/** Uma ligação do fluxo, em palavras. */
function describeLink(agents: readonly Agent[], link: Link): string {
  const from = nameOf(agents, link.from);
  const to = nameOf(agents, link.to);
  return link.kind === 'call'
    ? `- ${from} chama ${to} para fazer uma parte do trabalho.`
    : `- ${from} manda relatos do que fez a ${to}.`;
}

/** Um agente da sala, numa linha: o nome, o slug e o que ele faz. */
function describeMember(agent: Agent): string {
  const what = agent.description.trim() || 'sem descrição';
  return `- ${agent.name} (\`${agent.slug}\`): ${what}`;
}

/** Como o líder conduz: delegando pelo provedor ou, sem quem chamar, fazendo as partes ele mesmo. */
function conduct(callable: readonly Agent[], others: readonly Agent[]): string[] {
  const delegate = [
    'Quem conversa com a pessoa é você. Divida o trabalho como o fluxo prevê: para cada parte, chame o agente responsável com a ferramenta de agentes, pelo slug dele, passando o contexto de que ele precisa.',
    'Quando o fluxo diz que um agente chama outro, você faz a ponte: chame o segundo com o que o primeiro produziu. Os relatos voltam para você; junte-os e responda à pessoa.',
  ];
  const alone = others.map((agent) => agent.name).join(', ');
  const lone =
    others.length === 0
      ? []
      : [
          `${alone} não pode${others.length === 1 ? '' : 'm'} ser chamado${others.length === 1 ? '' : 's'} daqui: faça essa parte você mesmo, seguindo o papel descrito acima.`,
        ];
  return [...(callable.length === 0 ? [] : delegate), ...lone];
}

/** As instruções do líder: o prompt dele, a missão, os agentes, o fluxo e como conduzir. */
function roomInstructions(room: Room, lead: Agent, members: readonly Agent[]): string {
  const everyone = [lead, ...members];
  const callable = lead.runtime.provider === DELEGATES ? crewOf(members) : [];
  const others = members.filter((member) => !callable.includes(member));
  return [
    lead.systemPrompt.trim(),
    `# A sala ${room.name}`,
    `Você é ${lead.name} e lidera a sala ${room.name}. ${room.description}`.trim(),
    `## Missão\n${room.brief.trim() || 'Sem missão escrita: siga o que a pessoa pedir.'}`,
    `## Os agentes da sala\n${members.map(describeMember).join('\n') || '- Só você.'}`,
    `## O fluxo\n${room.links.map((link) => describeLink(everyone, link)).join('\n') || '- Sem ligações: você decide quem chamar.'}`,
    `## Como conduzir\n${conduct(callable, others).join('\n\n') || 'Faça o trabalho você mesmo.'}`,
  ]
    .filter((part) => part !== '')
    .join('\n\n');
}

/** Os agentes que o líder pode chamar: os que rodam no provedor que delega. */
function crewOf(members: readonly Agent[]): Agent[] {
  return members.filter((member) => member.runtime.provider === DELEGATES);
}

/** Um agente da sala como o provedor o chama: o prompt dele, com o lugar dele na sala. */
function crewmateOf(room: Room, lead: Agent, member: Agent): NonNullable<Turn['crew']>[number] {
  const place = `Você faz parte da sala ${room.name}, liderada por ${lead.name}, que te chama para uma parte do trabalho. Responda com o que fez, como um relato.`;
  return {
    name: member.slug,
    description: member.description.trim() || `${member.name}, da sala ${room.name}.`,
    prompt: [member.systemPrompt.trim(), place].filter((part) => part !== '').join('\n\n'),
    model: member.runtime.model,
  };
}

/** Com quem o chat abre conversas, uma linha cada. */
function describeTargets(targets: readonly Callable[]): string {
  return targets
    .map(({ subject, name, description }) => {
      const kind = subject.kind === 'room' ? 'sala' : 'agente';
      const what = description.trim() === '' ? '' : ` — ${description.trim()}`;
      return `- ${kind} \`${subject.slug}\`: ${name}${what}`;
    })
    .join('\n');
}

/** O que a ferramenta de abrir conversas diz ao modelo: o que ela faz e com quem. */
function callsDescription(targets: readonly Callable[]): string {
  return [
    'Abre uma conversa com um agente ou uma sala do Verbo ADE e manda a primeira mensagem. A conversa roda sozinha, num chat próprio que a pessoa acompanha; aqui só volta o aviso de que ela abriu. Use quando a pessoa pedir para chamar um agente ou uma sala, ou quando a tarefa for de um deles. Numa sala, o líder conduz e reparte o trabalho como o fluxo dela prevê.',
    `Com quem (kind e slug):\n${describeTargets(targets)}`,
  ].join('\n\n');
}

/**
 * Prepara o turno de um chat: resolve o chat e a conta (como o `ResolveService`) e diz o que o turno
 * leva, pelo que o chat é: livre (todos os MCPs da conta e, no provedor que
 * delega, os agentes e as salas com quem ele abre conversas), com um agente (o prompt e os MCPs dele)
 * ou com uma sala (o líder, com a missão, o fluxo e os agentes que ele chama). Lido a cada turno:
 * mudar o agente ou a sala muda a conversa a partir do próximo.
 */
export class BriefService {
  constructor(
    private readonly resolve: ResolveService,
    private readonly definitions: DefinitionsRepository,
    private readonly plans: PlansRepository,
    private readonly create: CreateService,
  ) {}

  /**
   * O chat (com a troca de runtime, se houver), a conta e o que o turno leva; uma conversa que o
   * chat abre roda pelo `launch`.
   */
  execute(
    id: string,
    change: Omit<Retarget, 'id'> | undefined,
    launch: Launch,
  ): Result<Briefed, AppError> {
    const target = this.resolve.execute(id, change);
    if (!target.ok) return target;
    const brief = this.briefOf(target.value.chat, target.value.account.mcp, launch);
    return brief.ok ? ok({ ...target.value, brief: brief.value }) : brief;
  }

  private briefOf(chat: Chat, mcp: readonly McpServer[], launch: Launch): Result<Brief, AppError> {
    const { subject } = chat;
    if (subject === undefined) return this.free(chat, mcp, launch);
    if (subject.kind === 'agent') return this.agent(subject.slug, mcp);
    return this.room(subject.slug, mcp);
  }

  /** Abre a conversa pedida (se o assunto existe) e a deixa rodando: o que contar ao modelo. */
  private calls(targets: readonly Callable[], launch: Launch): Calls {
    return {
      description: callsDescription(targets),
      start: ({ kind, slug, message }) => {
        const known = targets.find(({ subject }) => subject.kind === kind && subject.slug === slug);
        if (!known) return Promise.resolve(`Nenhum ${kind} ${slug}: veja com quem na descrição.`);
        const created = this.create.execute({ subject: known.subject });
        if (!created.ok) return Promise.resolve(`A conversa não abriu: ${created.error.message}`);
        launch(created.value.id, message);
        return Promise.resolve(
          `Conversa com ${known.name} aberta (${created.value.id}): ela roda sozinha e aparece nos chats, onde a pessoa acompanha e responde.`,
        );
      },
    };
  }

  /** Um chat livre: os MCPs da conta e, no provedor que delega, as conversas que ele abre. */
  private free(chat: Chat, mcp: readonly McpServer[], launch: Launch): Result<Brief, AppError> {
    if (chat.runtime.provider !== DELEGATES) return ok({ mcp });
    const library = this.definitions.list();
    if (!library.ok) return library;
    const plans = this.plans.list();
    if (!plans.ok) return plans;
    const agents = library.value.agents.map((agent) => ({
      subject: { kind: 'agent' as const, slug: agent.slug },
      name: agent.name,
      description: agent.description,
    }));
    const rooms = plans.value.rooms.map((room) => ({
      subject: { kind: 'room' as const, slug: room.slug },
      name: room.name,
      description: room.description,
    }));
    const targets = [...agents, ...rooms];
    return ok(targets.length === 0 ? { mcp } : { mcp, calls: this.calls(targets, launch) });
  }

  private agent(slug: string, mcp: readonly McpServer[]): Result<Brief, AppError> {
    const agent = this.definitions.read(slug);
    if (!agent.ok) return agent;
    const instructions = agent.value.systemPrompt.trim();
    const granted = accessible(agent.value, mcp);
    return ok(instructions === '' ? { mcp: granted } : { mcp: granted, instructions });
  }

  private room(slug: string, mcp: readonly McpServer[]): Result<Brief, AppError> {
    const room = this.plans.read(slug);
    if (!room.ok) return room;
    const lead = this.definitions.read(room.value.lead);
    if (!lead.ok) return lead;
    const members: Agent[] = [];
    for (const member of room.value.members.filter((name) => name !== room.value.lead)) {
      const agent = this.definitions.read(member);
      if (!agent.ok) return agent;
      members.push(agent.value);
    }
    const crew =
      lead.value.runtime.provider === DELEGATES
        ? crewOf(members).map((member) => crewmateOf(room.value, lead.value, member))
        : [];
    return ok({
      mcp: accessible(lead.value, mcp),
      instructions: roomInstructions(room.value, lead.value, members),
      ...(crew.length === 0 ? {} : { crew }),
    });
  }
}
