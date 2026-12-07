import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Runtime } from '../../../../shared/schemas/agent.schema';
import type {
  Chat,
  ImageInput,
  Launch,
  Reply,
  Turn,
  TurnEvent,
  TurnImage,
  TurnOutcome,
} from '../../../../shared/schemas/chat.schema';
import type { Tokens } from '../../../../shared/schemas/metrics.schema';
import type { TurnsRepository } from '../repositories/turns.repository';
import type { AskService } from './ask.service';
import type { Briefed } from './brief.service';
import type { ConverseService } from './converse.service';
import type { RecordService } from './record.service';

/** Quem grava no histórico (o `RecordService`, ou quem o acompanha, como o `SpotService`). */
type HistoryService = Pick<RecordService, 'execute'>;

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
  /**
   * A mensagem abre uma tarefa de fluxo própria, sem ninguém que delegou (a de um gatilho): o turno
   * conta nas métricas como a execução de uma tarefa nova, com os evals do agente no fim.
   */
  readonly flow?: boolean;
}

/** O aviso de um turno interrompido pelo prazo, em minutos. */
function overdue(limit: number): string {
  return `O turno passou do prazo de ${String(Math.round(limit / 60_000))} min e foi interrompido.`;
}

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
 * Roda um turno já ocupado e com o brief pronto: abre no histórico a mensagem (ou a marca da
 * retomada), conversa com o provedor gravando cada evento assim que ele chega, leva à pessoa os
 * pedidos do provedor e fecha o turno no histórico com o fim e os erros (o prazo que o interrompeu).
 */
export class TurnService {
  constructor(
    private readonly record: HistoryService,
    private readonly converse: ConverseService,
    private readonly turns: TurnsRepository,
    private readonly asks: AskService,
  ) {}

  /**
   * Abre o turno no histórico (a mensagem da pessoa, ou a marca da retomada) e diz o que vai ao
   * provedor: o texto, ou, retomando uma sessão, o pedido para continuar de onde parou.
   */
  private open(
    chat: Chat,
    message: Message,
    before?: Parameters<Launch>[2],
  ): Result<{ current: Chat; images: readonly TurnImage[]; prompt: string }, AppError> {
    const opened = this.record.execute(
      chat,
      message.resume
        ? { kind: 'resume' }
        : { kind: 'user', text: message.text, images: message.images },
    );
    if (!opened.ok) return opened;
    before?.(chat);
    const prompt = message.resume && chat.session !== undefined ? CONTINUE : message.text;
    return ok({ current: opened.value.chat, images: opened.value.images, prompt });
  }

  /** Os erros do fim do turno: o prazo que o interrompeu e o motivo de o provedor ter parado. */
  private warn(
    chat: string,
    outcome: Result<TurnOutcome, AppError>,
    emit: (event: TurnEvent) => void,
  ): void {
    const late = this.turns.overdue(chat);
    if (late !== null) emit({ type: 'error', message: overdue(late) });
    if (!outcome.ok) emit({ type: 'error', message: outcome.error.message });
  }

  async execute(
    { chat, account, brief }: Briefed,
    message: Message,
    before?: Parameters<Launch>[2],
  ): Promise<Result<Reply, AppError>> {
    const opened = this.open(chat, message, before);
    if (!opened.ok) return opened;
    const { current, prompt } = opened.value;
    let broken: AppError | undefined;
    let said = '';
    let failure = '';
    let tokens: Tokens | undefined;
    let interrupted = false;
    const emit = (event: TurnEvent): void => {
      if (event.type === 'text') said = event.text;
      if (event.type === 'error') failure = event.message;
      if (event.type === 'partial')
        return this.turns.arrive(chat.id, { kind: event.kind, text: event.text });
      if (event.type === 'text' || event.type === 'reasoning') this.turns.arrive(chat.id, null);
      const recorded = this.record.execute(current, { kind: 'event', event });
      if (!recorded.ok) broken ??= recorded.error;
    };
    const turn: Turn = {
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
      onSteer: (steer) => this.turns.bindSteer(chat.id, steer),
      onStop: (stop) =>
        this.turns.bind(chat.id, () => {
          interrupted = true;
          stop();
        }),
      // O consumo vai às métricas quando o turno é de uma execução (delegação ou iteração).
      onTokens: (value) => {
        tokens = value;
      },
      ask: async (request) => {
        const answer = await this.asks.execute(chat.id, request, message.flow === true);
        emit({ type: 'ask', ask: request, answer });
        return answer;
      },
    };
    const outcome = await this.converse.execute({
      provider: chat.runtime.provider,
      project: chat.project,
      account: account.environment,
      turn,
      emit,
    });
    this.warn(chat.id, outcome, emit);
    const succeeded = outcome.ok && outcome.value.ok && broken === undefined;
    const session = outcome.ok ? outcome.value.session : undefined;
    const ended = this.record.execute(current, { kind: 'end', ok: succeeded, session });
    if (!ended.ok) return ended;
    if (broken !== undefined) return fail(broken);
    return ok({
      ok: succeeded,
      text: succeeded ? said : failure || said,
      interrupted,
      tokens,
    });
  }
}
