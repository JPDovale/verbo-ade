import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import type {
  Chat,
  ImageInput,
  TurnEvent,
  TurnImage,
} from '../../../../shared/schemas/chat.schema';
import type { RuntimeService } from '../../connections/services/runtime.service';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { BriefService, Briefed } from './brief.service';
import type { Launch, Reply } from '../../../../shared/schemas/chat.schema';
import type { RecordService } from './record.service';

export interface Message {
  readonly id: string;
  readonly text: string;
  readonly images: readonly ImageInput[];
  /** Como o chat passa a rodar a partir desta mensagem (sem ele, como já rodava). */
  readonly runtime?: Runtime | undefined;
  /** A conta do chat a partir desta mensagem (do provedor do runtime). */
  readonly connection?: string | undefined;
  /**
   * Retoma o turno que o servidor deixou no meio (a máquina reiniciou, o processo caiu): nada da
   * pessoa entra no histórico, só a marca da retomada, e o provedor continua a mesma sessão. Sem
   * sessão (o turno caiu antes de o provedor dizer qual era), o texto vai de novo.
   */
  readonly resume?: boolean;
}

/** Um turno que terminou: o chat, se deu certo e o que ele respondeu por último (ou o erro). */
type Delivered = { readonly id: string } & Reply;

const BUSY = { code: 'busy', message: 'Este chat já está respondendo: espere ou interrompa.' };

/** O que o provedor recebe ao retomar um turno interrompido na mesma sessão. */
const CONTINUE =
  'Your previous turn was interrupted because the Verbo server stopped (for example, the machine ' +
  'restarted). Continue the task from where you stopped. Check the current state first and do not ' +
  'redo work that is already done.';

/**
 * Onde o turno trabalha: na cópia de trabalho da tarefa, senão na pasta do projeto do chat, senão na
 * pasta de trabalho da conta.
 */
function workspaceOf(chat: Chat, workspace: string): string {
  return chat.worktree?.path ?? chat.project ?? workspace;
}

/**
 * Manda uma mensagem e espera o turno inteiro; com um runtime (e uma conta), o chat passa a rodar
 * assim antes. O turno usa todos os servidores MCP da conta. Todo evento passa pelo `RecordService`
 * assim que o provedor o emite: o histórico em disco é a conversa, e é dele que a tela lê enquanto o
 * turno roda. Um pedido do provedor (uma permissão, perguntas) espera a pessoa responder, e o pedido
 * com a resposta também vai para o histórico. O turno leva o que o `BriefService` diz: os MCPs e,
 * com um agente ou uma sala, o prompt, o fluxo da sala e os agentes que o líder chama; num chat
 * livre, os agentes a quem ele delega: cada tarefa roda no chat próprio do agente.
 */
export class SendService {
  constructor(
    private readonly brief: BriefService,
    private readonly record: RecordService,
    private readonly runtimes: RuntimeService,
    private readonly turns: TurnsRepository,
  ) {}

  async execute(message: Message): Promise<Result<{ id: string; ok: boolean }, AppError>> {
    const begun = this.begin(message);
    if (!begun.ok) return begun;
    const sent = await begun.value;
    return sent.ok ? ok({ id: sent.value.id, ok: sent.value.ok }) : sent;
  }

  /**
   * Confere a mensagem e começa o turno: o que impede de começar volta logo; o turno é a promessa,
   * com o que ele respondeu por último (ou o erro).
   */
  private begin(message: Message): Result<Promise<Result<Delivered, AppError>>, AppError> {
    if (!message.resume && message.text.trim() === '' && message.images.length === 0)
      return fail({ code: 'empty-message', message: 'Escreva uma mensagem ou anexe uma imagem.' });
    if (this.turns.isRunning(message.id)) return fail(BUSY);
    const change =
      message.runtime === undefined
        ? undefined
        : { runtime: message.runtime, connection: message.connection };
    const launch: Launch = (id, text) => this.begin({ id, text, images: [] });
    const target = this.brief.execute(message.id, change, launch);
    if (!target.ok) return target;
    if (!this.turns.start(message.id)) return fail(BUSY);
    return ok(this.run(target.value, message).finally(() => this.turns.finish(message.id)));
  }

  /**
   * Abre o turno no histórico (a mensagem da pessoa, ou a marca da retomada) e diz o que vai ao
   * provedor: o texto, ou, retomando uma sessão, o pedido para continuar de onde parou.
   */
  private open(
    chat: Chat,
    message: Message,
  ): Result<{ current: Chat; images: readonly TurnImage[]; prompt: string }, AppError> {
    const opened = this.record.execute(
      chat,
      message.resume
        ? { kind: 'resume' }
        : { kind: 'user', text: message.text, images: message.images },
    );
    if (!opened.ok) return opened;
    const prompt = message.resume && chat.session !== undefined ? CONTINUE : message.text;
    return ok({ current: opened.value.chat, images: opened.value.images, prompt });
  }

  private async run(
    { chat, account, brief }: Briefed,
    message: Message,
  ): Promise<Result<Delivered, AppError>> {
    const opened = this.open(chat, message);
    if (!opened.ok) return opened;
    const { current, prompt } = opened.value;
    let broken: AppError | undefined;
    let said = '';
    let failure = '';
    const emit = (event: TurnEvent): void => {
      if (event.type === 'text') said = event.text;
      if (event.type === 'error') failure = event.message;
      if (event.type === 'partial')
        return this.turns.arrive(chat.id, { kind: event.kind, text: event.text });
      if (event.type === 'text' || event.type === 'reasoning') this.turns.arrive(chat.id, null);
      const recorded = this.record.execute(current, { kind: 'event', event });
      if (!recorded.ok) broken ??= recorded.error;
    };
    const outcome = await this.runtimes.execute(chat.runtime.provider).converse(
      account.environment,
      {
        prompt,
        images: opened.value.images,
        cwd: workspaceOf(chat, account.workspace),
        runtime: chat.runtime,
        session: chat.session,
        ...brief,
        onSession: (session) => {
          const recorded = this.record.execute(current, { kind: 'session', session });
          if (!recorded.ok) broken ??= recorded.error;
        },
        onStop: (stop) => this.turns.bind(chat.id, stop),
        ask: async (request) => {
          const answer = await this.turns.ask(chat.id, request);
          emit({ type: 'ask', ask: request, answer });
          return answer;
        },
      },
      emit,
    );
    if (!outcome.ok) emit({ type: 'error', message: outcome.error.message });
    const succeeded = outcome.ok && outcome.value.ok && broken === undefined;
    const session = outcome.ok ? outcome.value.session : undefined;
    const ended = this.record.execute(current, { kind: 'end', ok: succeeded, session });
    if (!ended.ok) return ended;
    if (broken !== undefined) return fail(broken);
    return ok({ id: chat.id, ok: succeeded, text: succeeded ? said : failure || said });
  }
}
