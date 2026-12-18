import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { DEFAULT_ATTEMPTS, type Agent } from '../../../../shared/schemas/agent.schema';
import type { Chat, Turn, Worktree } from '../../../../shared/schemas/chat.schema';
import type { McpServer } from '../../../../shared/schemas/mcp.schema';
import type { Launch } from '../../../../shared/schemas/chat.schema';
import type { MemberService } from './member.service';
import type { ToolsService } from './tools.service';
import type { ResolveService, Target } from './resolve.service';
import type { Retarget } from './retarget.service';
import type { LeadService } from './lead.service';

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
    `Esta conversa trabalha numa worktree do projeto, em \`${worktree.path}\`, na branch \`${worktree.branch}\`. Trabalhe nela; não mexa na pasta original do projeto nem em outras branches. Cada tarefa que você delegar (\`delegate\`) ganha a própria cópia e a própria branch, saídas da base do projeto, não desta worktree; os subagentes (\`run_subagents\`) trabalham nesta pasta, com você.`,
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
    private readonly lead: LeadService,
    private readonly tools: ToolsService,
    private readonly members: MemberService,
  ) {}

  /** O chat (com a troca de runtime, se houver), a conta e o que o turno leva; delega pelo `launch`. */
  async execute(
    id: string,
    change: Omit<Retarget, 'id'> | undefined,
    launch: Launch,
  ): Promise<Result<Briefed, AppError>> {
    const target = this.resolve.execute(id, change);
    if (!target.ok) return target;
    const brief = await this.briefOf(target.value.chat, target.value.account.mcp);
    if (!brief.ok) return brief;
    const toolbox = await this.tools.execute(target.value.chat, launch);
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

  private async briefOf(chat: Chat, mcp: readonly McpServer[]): Promise<Result<Brief, AppError>> {
    const { subject } = chat;
    if (subject === undefined) {
      const { worktree, subagent } = chat;
      const parts = [
        ...(subagent === undefined ? [] : [subagentInstructions(subagent.label)]),
        ...(worktree === undefined ? [] : [chosenInstructions(worktree)]),
      ];
      return ok(parts.length === 0 ? { mcp } : { mcp, instructions: parts.join('\n\n') });
    }
    if (subject.kind === 'agent') return await this.agent(chat, subject.slug, mcp);
    return await this.lead.execute(subject.slug, chat.project, mcp);
  }

  private async agent(
    chat: Chat,
    slug: string,
    mcp: readonly McpServer[],
  ): Promise<Result<Brief, AppError>> {
    const agent = await this.members.execute(slug, chat.project, chat.worktree?.branch);
    if (!agent.ok) return agent;
    const delegated =
      chat.parent === undefined ? '' : delegatedInstructions(agent.value, chat.worktree);
    const instructions = [agent.value.systemPrompt.trim(), delegated]
      .filter((part) => part !== '')
      .join('\n\n');
    const granted = accessible(agent.value, mcp);
    return ok(instructions === '' ? { mcp: granted } : { mcp: granted, instructions });
  }
}
