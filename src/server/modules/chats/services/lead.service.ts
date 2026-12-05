import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { Turn } from '../../../../shared/schemas/chat.schema';
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import type { Link, Room } from '../../../../shared/schemas/room.schema';
import type { RuntimeService } from '../../connections/services/runtime.service';
import type { PlansRepository } from '../../rooms/repositories/plans.repository';
import type { MemberService } from './member.service';

/** O que o turno do líder leva: os MCPs dele, as instruções da sala e os agentes que ele chama. */
type Lead = Pick<Turn, 'mcp' | 'instructions' | 'crew'>;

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
function roomInstructions(
  room: Room,
  lead: Agent,
  members: readonly Agent[],
  crew: boolean,
): string {
  const everyone = [lead, ...members];
  const callable = crew ? crewOf(lead, members) : [];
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

/** Os agentes que o líder pode chamar como subagentes do harness dele: os que rodam no mesmo harness. */
function crewOf(lead: Agent, members: readonly Agent[]): Agent[] {
  return members.filter((member) => member.runtime.provider === lead.runtime.provider);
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

/**
 * O turno do líder de uma sala: o prompt dele com a missão, os agentes, o fluxo e como conduzir. Se o
 * harness do líder declara que chama subagentes (`crew`), os agentes da sala no mesmo harness vão
 * como subagentes dele; os outros, ele faz as partes deles.
 */
export class LeadService {
  constructor(
    private readonly plans: PlansRepository,
    private readonly members: MemberService,
    private readonly runtimes: RuntimeService,
  ) {}

  async execute(
    slug: string,
    project: string | undefined,
    mcp: readonly McpServer[],
  ): Promise<Result<Lead, AppError>> {
    const room = this.plans.read(slug, project);
    if (!room.ok) return room;
    const lead = await this.members.execute(room.value.lead, project);
    if (!lead.ok) return lead;
    const members: Agent[] = [];
    for (const member of room.value.members.filter((name) => name !== room.value.lead)) {
      const agent = await this.members.execute(member, project);
      if (!agent.ok) return agent;
      members.push(agent.value);
    }
    const leads = this.runtimes.descriptors.some(
      (harness) => harness.id === lead.value.runtime.provider && harness.crew,
    );
    const crew = leads
      ? crewOf(lead.value, members).map((member) => crewmateOf(room.value, lead.value, member))
      : [];
    return ok({
      mcp: accessible(lead.value, mcp),
      instructions: roomInstructions(room.value, lead.value, members, leads),
      ...(crew.length === 0 ? {} : { crew }),
    });
  }
}
