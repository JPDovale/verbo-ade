import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { DEFAULT_ATTEMPTS, type Agent } from '../../../../shared/schemas/agent.schema';
import type { Chat, Turn, Worktree } from '../../../../shared/schemas/chat.schema';
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import type { Link, Room } from '../../../../shared/schemas/room.schema';
import type { PlansRepository } from '../../rooms/repositories/plans.repository';
import type { Launch } from '../../../../shared/schemas/chat.schema';
import type { MemberService } from './member.service';
import type { ToolsService } from './tools.service';
import type { ResolveService, Target } from './resolve.service';
import type { Retarget } from './retarget.service';

/**
 * O que um turno leva além da mensagem: os MCPs que ele pode usar, as instruções (o prompt do
 * agente, ou o do líder com o fluxo da sala), os agentes que o líder chama e os agentes a quem o
 * chat delega tarefas.
 */
type Brief = Pick<Turn, 'mcp' | 'instructions' | 'crew' | 'calls' | 'tools' | 'delegated'>;

/** Um chat pronto para o turno: ele, a conta e o que o turno leva. */
export interface Briefed extends Target {
  readonly brief: Brief;
}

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

/** O provedor que chama subagentes (os agentes da sala, pelo líder): o Claude Code. */
const DELEGATES = 'claude-code';

/** Onde a tarefa trabalha: a cópia só dela, a branch e como trabalhar nela. */
function worktreeInstructions(worktree: Worktree): string {
  return [
    '## Onde você trabalha',
    `Esta tarefa tem uma cópia de trabalho só dela: uma worktree do projeto em \`${worktree.path}\`, na branch \`${worktree.branch}\`, que saiu de \`${worktree.from}\`. Trabalhe nela e faça os commits do que mudar nessa branch; não mexa na pasta original do projeto nem em outras branches. Os agentes que você chamar trabalham nesta mesma cópia.`,
    'A cópia é limpa: as dependências e os arquivos fora do git (um `.env`, por exemplo) não vêm junto. Instale ou crie o que a tarefa precisar.',
  ].join('\n\n');
}

/** Onde um chat da pessoa trabalha, quando ela escolheu uma worktree para ele. */
function chosenInstructions(worktree: Worktree): string {
  return [
    '## Onde você trabalha',
    `Esta conversa trabalha numa worktree do projeto, em \`${worktree.path}\`, na branch \`${worktree.branch}\`. Trabalhe nela; não mexa na pasta original do projeto nem em outras branches. Os agentes que você chamar trabalham nesta mesma cópia.`,
    'Os arquivos fora do git (as dependências, um `.env`) podem não estar nela: instale ou crie o que precisar.',
  ].join('\n\n');
}

/** O que um subagente sabe: quem o chamou, para quê e o que devolver. */
function subagentInstructions(label: string): string {
  return [
    '# Um subagente',
    `Você é um subagente, chamado por outra conversa do Verbo ADE para fazer uma parte do trabalho dela: "${label}". Ela não vê esta conversa e espera a sua resposta para continuar.`,
    'Faça só a sua parte, na pasta em que você está: outros subagentes podem estar trabalhando ao mesmo tempo em outras partes, então não mexa em arquivos fora do que a tarefa pede e não rode comandos pesados (suítes inteiras de testes, containers, builds) sem a tarefa pedir. Quando terminar, responda com um resumo do que fez, do resultado e do que ficou faltando: é isso que volta para quem chamou.',
  ].join('\n\n');
}

/** Se o chat trabalha para outro (uma tarefa delegada ou um subagente): ninguém o acompanha. */
function isHelper(chat: Chat): boolean {
  return chat.parent !== undefined || chat.subagent !== undefined;
}

/** Um eval, numa linha: o nome e o que ele roda. */
function describeEval(check: NonNullable<Agent['evals']>[number]): string {
  return check.script === undefined
    ? `- ${check.name}: a bateria \`${check.suite ?? ''}\` dos testes do projeto`
    : `- ${check.name}: \`${check.script}\`, da pasta do agente`;
}

/** Os evals que dizem que o trabalho terminou, e como eles rodam (nada sem evals). */
function evalsInstructions(agent: Agent): string[] {
  const checks = agent.evals ?? [];
  if (checks.length === 0) return [];
  const attempts = agent.attempts ?? DEFAULT_ATTEMPTS;
  return [
    [
      '## Os evals',
      'Seu trabalho só é aceito quando todas estas verificações saírem com código 0:',
      ...checks.map(describeEval),
    ].join('\n'),
    `Elas rodam quando você termina o turno, na pasta em que você trabalha (as baterias, na fila de testes, com o código como ele está). Se alguma falhar, você recebe a saída para corrigir, até ${String(attempts)} rodada${attempts === 1 ? '' : 's'} de trabalho.`,
  ];
}

/** O que um agente com uma tarefa delegada sabe: quem chamou, o que devolver, onde trabalha e os evals. */
function delegatedInstructions(agent: Agent, worktree: Worktree | undefined): string {
  return [
    '# Uma tarefa delegada',
    `Você é ${agent.name}, chamado por outra conversa do Verbo ADE para fazer uma tarefa do seu papel. Ela não vê esta conversa: quando terminar, responda com um resumo do que fez e do resultado, que é o que volta para quem chamou.`,
    ...(worktree === undefined ? [] : [worktreeInstructions(worktree)]),
    ...evalsInstructions(agent),
  ].join('\n\n');
}

/**
 * Prepara o turno de um chat: resolve o chat e a conta (como o `ResolveService`) e diz o que o turno
 * leva, pelo que o chat é: livre (todos os MCPs da conta), com um agente (o prompt e os MCPs dele)
 * ou com uma sala (o líder, com a missão, o fluxo e os agentes que ele chama); um agente com uma
 * tarefa delegada sabe quem chamou e o que devolver. As ferramentas do app (a quem o chat passa
 * tarefas, os testes do projeto), o `ToolsService` diz. Lido a cada turno: mudar o agente ou a sala muda a conversa a partir do
 * próximo. Num projeto, os agentes e a sala são os da `.verbo` dele, cada agente com o runtime que a
 * pessoa escolheu (senão, o padrão). Um agente numa cópia de trabalho leva as aprovações da pessoa
 * na branch dela, como autorização formal (o `MemberService`).
 */
export class BriefService {
  constructor(
    private readonly resolve: ResolveService,
    private readonly plans: PlansRepository,
    private readonly tools: ToolsService,
    private readonly members: MemberService,
  ) {}

  /** O chat (com a troca de runtime, se houver), a conta e o que o turno leva; delega pelo `launch`. */
  execute(
    id: string,
    change: Omit<Retarget, 'id'> | undefined,
    launch: Launch,
  ): Result<Briefed, AppError> {
    const target = this.resolve.execute(id, change);
    if (!target.ok) return target;
    const brief = this.briefOf(target.value.chat, target.value.account.mcp);
    if (!brief.ok) return brief;
    const toolbox = this.tools.execute(target.value.chat, launch);
    if (!toolbox.ok) return toolbox;
    const { calls, tools } = toolbox.value;
    const briefed = {
      ...brief.value,
      ...(isHelper(target.value.chat) ? { delegated: true } : {}),
      ...(calls === null ? {} : { calls }),
      ...(tools.length === 0 ? {} : { tools }),
    };
    return ok({ ...target.value, brief: briefed });
  }

  private briefOf(chat: Chat, mcp: readonly McpServer[]): Result<Brief, AppError> {
    const { subject } = chat;
    if (subject === undefined) {
      const { worktree, subagent } = chat;
      const parts = [
        ...(subagent === undefined ? [] : [subagentInstructions(subagent.label)]),
        ...(worktree === undefined ? [] : [chosenInstructions(worktree)]),
      ];
      return ok(parts.length === 0 ? { mcp } : { mcp, instructions: parts.join('\n\n') });
    }
    if (subject.kind === 'agent') return this.agent(chat, subject.slug, mcp);
    return this.room(subject.slug, chat.project, mcp);
  }

  private agent(chat: Chat, slug: string, mcp: readonly McpServer[]): Result<Brief, AppError> {
    const agent = this.members.execute(slug, chat.project, chat.worktree?.branch);
    if (!agent.ok) return agent;
    const delegated =
      chat.parent === undefined ? '' : delegatedInstructions(agent.value, chat.worktree);
    const instructions = [agent.value.systemPrompt.trim(), delegated]
      .filter((part) => part !== '')
      .join('\n\n');
    const granted = accessible(agent.value, mcp);
    return ok(instructions === '' ? { mcp: granted } : { mcp: granted, instructions });
  }

  /** Um agente do lugar do chat, como ele roda para a pessoa. */
  private member(slug: string, project: string | undefined): Result<Agent, AppError> {
    return this.members.execute(slug, project);
  }

  private room(
    slug: string,
    project: string | undefined,
    mcp: readonly McpServer[],
  ): Result<Brief, AppError> {
    const room = this.plans.read(slug, project);
    if (!room.ok) return room;
    const lead = this.member(room.value.lead, project);
    if (!lead.ok) return lead;
    const members: Agent[] = [];
    for (const member of room.value.members.filter((name) => name !== room.value.lead)) {
      const agent = this.member(member, project);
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
