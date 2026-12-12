import { z } from 'zod';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Agent } from '../../../../shared/schemas/agent.schema';
import type { AppTool, Chat, ChatEvent } from '../../../../shared/schemas/chat.schema';
import type { TranscriptsRepository } from '../repositories/transcripts.repository';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { Launch, Reply } from '../../../../shared/schemas/chat.schema';
import type { DispatchService } from './dispatch.service';
import type { ReachService } from './reach.service';

/** A entrada da `continue_agent`. */
const continueInput = z.object({
  conversation: z.string().min(1).describe('O id da conversa do agente a retomar, como na lista.'),
  message: z
    .string()
    .min(1)
    .describe('O que o agente deve fazer agora: continuar de onde parou, e o que faltou.'),
});

/** Quantas conversas a ferramenta mostra (as mais novas). */
const LISTED = 12;

/** Em que pé a conversa de um agente está, pelo histórico: o fim do último turno. */
function stateOf(events: readonly ChatEvent[]): string {
  const last = events.findLast((event) => event.type === 'end' || event.type === 'user');
  if (last === undefined) return 'ainda sem mensagens';
  if (last.type === 'user') return 'parou no meio de um turno';
  return last.ok ? 'terminou o último turno' : 'parou com erro';
}

/** O que volta ao modelo depois que o agente retomado responde (ou falha). */
function answered(name: string, id: string, reply: Result<Reply, AppError>): string {
  if (!reply.ok) return `${name} não respondeu na conversa ${id}: ${reply.error.message}`;
  const text = reply.value.text.trim();
  const how = reply.value.ok ? 'retomou e respondeu' : 'retomou e terminou com erro';
  return text === ''
    ? `${name} ${how} (conversation: ${id}), sem texto.`
    : `${name} ${how} (conversation: ${id}):\n\n${text}`;
}

/** Uma conversa que dá para retomar: o chat, o agente dela e em que pé ela está. */
interface Resumable {
  readonly chat: Chat;
  readonly agent: Agent;
  readonly state: string;
}

/** Uma conversa na lista da ferramenta, numa linha. */
function describe({ chat, agent, state }: Resumable): string {
  const title = chat.title.trim() === '' ? 'sem título' : `"${chat.title.trim()}"`;
  const branch = chat.worktree === undefined ? '' : ` · branch ${chat.worktree.branch}`;
  return `- \`${chat.id}\`: ${agent.name} — ${title} · ${state}${branch}`;
}

/** O que a ferramenta diz ao modelo: o que ela faz, se ele espera e as conversas. */
function toolDescription(listed: readonly Resumable[], waits: boolean): string {
  return [
    'Retoma a conversa de um agente que parou: no meio de um turno, com erro, ou que terminou com a tarefa pela metade. O agente continua de onde estava, com tudo o que já fez naquela conversa (e na mesma cópia de trabalho, se a tarefa tem uma), sem começar do zero. Use quando uma tarefa delegada se perdeu ou parou; para uma tarefa nova, use delegate. Em message, diga o que ele deve fazer agora (continuar de onde parou, e o que faltou).',
    waits
      ? 'Você espera ele terminar: a resposta dele volta aqui.'
      : 'Você não espera por ele: ele segue no chat dele, na barra lateral, onde a pessoa acompanha.',
    `Conversas que você pode retomar (conversation), das mais novas para as mais antigas:\n${listed.map(describe).join('\n')}`,
  ].join('\n\n');
}

/**
 * A ferramenta `continue_agent`: retomar a conversa de um agente que parou, em vez de começar outra.
 * Ela alcança as conversas dos agentes que o chat alcança (os mesmos da `delegate`), no mesmo lugar
 * (o mesmo projeto, ou fora de um), menos a do próprio chat; a que está rodando agora não é
 * retomada, e a arquivada também não (nem aparece na lista: só desarquivar a reabre). O agente
 * continua na mesma sessão do provedor e na mesma cópia de trabalho. Como na `delegate`, o chat da
 * pessoa segue sem esperar, e um agente com uma tarefa delegada espera a resposta. Sem conversa
 * nenhuma a retomar, a ferramenta não aparece.
 */
export class ContinueService {
  constructor(
    private readonly reach: ReachService,
    private readonly transcripts: TranscriptsRepository,
    private readonly turns: TurnsRepository,
    private readonly dispatch: DispatchService,
  ) {}

  execute(chat: Chat, launch: Launch): Result<AppTool | null, AppError> {
    if (chat.subject?.kind === 'room') return ok(null);
    const agents = this.reach.execute(chat);
    if (!agents.ok) return agents;
    const archive = this.transcripts.list();
    if (!archive.ok) return archive;
    const listed = archive.value.chats
      .flatMap((other) => this.resumable(chat, other, agents.value))
      .slice(0, LISTED);
    if (listed.length === 0) return ok(null);
    const waits = chat.parent !== undefined;
    return ok({
      name: 'continue_agent',
      description: toolDescription(listed, waits),
      input: continueInput,
      start: async (input) => {
        const parsed = continueInput.safeParse(input);
        if (!parsed.success)
          return 'Diga a conversa (conversation) e o que o agente deve fazer (message).';
        const { conversation, message } = parsed.data;
        const target = this.transcripts.read(conversation);
        if (target.ok && target.value.archivedAt !== undefined)
          return `A conversa ${conversation} está arquivada e não pode ser retomada: para continuar o trabalho, use delegate sem \`conversation\` para começar uma conversa nova.`;
        const found = target.ok ? this.resumable(chat, target.value, agents.value) : [];
        const [resumable] = found;
        if (resumable === undefined)
          return `A conversa ${conversation} não é de um agente que você pode retomar daqui: veja a lista na descrição.`;
        const { name } = resumable.agent;
        if (this.turns.isRunning(conversation))
          return `${name} ainda está trabalhando na conversa ${conversation}: espere ela terminar.`;
        const dispatched = await this.dispatch.execute(resumable.chat, message, launch, chat);
        if (!dispatched.ok) return `${name} não retomou a conversa: ${dispatched.error.message}`;
        const { finished } = dispatched.value;
        if (waits) return answered(name, conversation, await finished);
        void finished;
        return `${name} retomou a conversa ${conversation} e segue nela, no chat dele, na barra lateral. Não espere por ele: termine o seu turno contando à pessoa o que retomou.`;
      },
    });
  }

  /** A conversa, se é de um agente que o chat alcança, no mesmo lugar, e não é a dele nem arquivada. */
  private resumable(chat: Chat, other: Chat, agents: readonly Agent[]): Resumable[] {
    const { subject } = other;
    if (other.id === chat.id || other.project !== chat.project || subject?.kind !== 'agent')
      return [];
    if (other.archivedAt !== undefined) return [];
    const agent = agents.find((candidate) => candidate.slug === subject.slug);
    if (agent === undefined) return [];
    if (this.turns.isRunning(other.id)) return [{ chat: other, agent, state: 'trabalhando agora' }];
    const events = this.transcripts.events(other);
    return [
      { chat: other, agent, state: events.ok ? stateOf(events.value) : 'histórico ilegível' },
    ];
  }
}
