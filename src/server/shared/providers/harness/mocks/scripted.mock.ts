import type { SignInFlow } from '../../../../../shared/kernel/command';
import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import type {
  Answer,
  Ask,
  Turn,
  TurnEvent,
  TurnOutcome,
} from '../../../../../shared/schemas/chat.schema';
import type { ShellCommand } from '../../../../../shared/schemas/command.schema';
import type {
  AccountEnvironment,
  Question,
  Quota,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import type { McpInventory, McpServer } from '../../../../../shared/schemas/mcp.schema';
import { HarnessProvider } from '../harness.provider';

/** O login que já terminou bem, quando o roteiro não diz outro. */
const FLOW: SignInFlow = {
  url: 'https://login.example/authorize',
  needsCode: false,
  answer: () => {},
  cancel: () => {},
  done: Promise.resolve({ ok: true, value: undefined }),
};

/** Responde o roteiro recebido e anota cada chamada (o método, a conta e a pergunta). */
export class ScriptedMock extends HarnessProvider {
  readonly calls: {
    readonly method: 'status' | 'login' | 'ask' | 'converse' | 'usage' | 'tools';
    readonly account: AccountEnvironment;
    readonly question?: Question;
    readonly turn?: Omit<Turn, 'onStop' | 'ask' | 'calls' | 'onSession' | 'onTokens' | 'commands'>;
    readonly servers?: readonly McpServer[];
  }[] = [];

  /** O que a pessoa respondeu a cada pedido do roteiro, na ordem. */
  readonly answers: Answer[] = [];

  /** Quantas vezes alguém interrompeu um turno (pela função que o turno recebeu). */
  stops = 0;

  constructor(
    private readonly script: {
      readonly status?: Result<SignInStatus, AppError>;
      readonly login?: Result<SignInFlow, AppError>;
      readonly ask?: Result<string, AppError>;
      /** Os servidores MCP como o provedor os vê (sem roteiro, nenhum). */
      readonly tools?: Result<McpInventory[], AppError>;
      /** O que o turno pede à pessoa antes de emitir os eventos, um pedido por vez. */
      readonly asks?: readonly Ask[];
      /** Os comandos de shell que o turno roda, cada um pela fila de comandos do turno. */
      readonly commands?: readonly ShellCommand[];
      /** As tarefas que o turno delega (pela ferramenta de delegar); a resposta vira texto. */
      readonly opens?: readonly { agent: string; task: string; conversation?: string }[];
      /** O uso do plano (sem roteiro, tudo bem e sem janelas). */
      readonly usage?: Result<Quota, AppError>;
      /** A sessão que o provedor conhece logo ao começar (avisada ao turno antes dos eventos). */
      readonly session?: string;
      /** Os eventos que o turno emite, na ordem. */
      readonly events?: readonly TurnEvent[];
      readonly outcome?: Result<TurnOutcome, AppError>;
      /** Antes de terminar, o turno espera esta promessa (para testar o que acontece enquanto roda). */
      readonly hold?: Promise<void>;
    } = {},
  ) {
    super();
  }

  override status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>> {
    this.calls.push({ method: 'status', account });
    return Promise.resolve(this.script.status ?? ok({ signedIn: true, detail: 'Conectado.' }));
  }

  override login(account: AccountEnvironment): Promise<Result<SignInFlow, AppError>> {
    this.calls.push({ method: 'login', account });
    return Promise.resolve(this.script.login ?? ok(FLOW));
  }

  override usage(account: AccountEnvironment): Promise<Result<Quota, AppError>> {
    this.calls.push({ method: 'usage', account });
    return Promise.resolve(this.script.usage ?? ok({ status: 'ok', windows: [] }));
  }

  override tools(
    account: AccountEnvironment,
    servers: readonly McpServer[],
  ): Promise<Result<McpInventory[], AppError>> {
    this.calls.push({ method: 'tools', account, servers });
    return Promise.resolve(this.script.tools ?? ok([]));
  }

  override ask(account: AccountEnvironment, question: Question): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'ask', account, question });
    return Promise.resolve(this.script.ask ?? ok('ok'));
  }

  override async converse(
    account: AccountEnvironment,
    turn: Turn,
    emit: (event: TurnEvent) => void,
  ): Promise<Result<TurnOutcome, AppError>> {
    const { onStop, ask, calls, onSession, onTokens: _tokens, commands, ...rest } = turn;
    this.calls.push({ method: 'converse', account, turn: rest });
    onStop(() => {
      this.stops += 1;
    });
    for (const request of this.script.asks ?? []) this.answers.push(await ask(request));
    if (this.script.commands !== undefined) await this.queue(commands);
    for (const call of this.script.opens ?? [])
      emit({ type: 'text', text: (await calls?.start(call)) ?? 'sem agentes' });
    this.reveal(onSession);
    (this.script.events ?? []).forEach(emit);
    await this.script.hold;
    return this.script.outcome ?? ok({ session: 'session-1', ok: true });
  }

  /** Passa cada comando do roteiro pela fila de comandos do turno, um por vez. */
  private async queue(commands: Turn['commands']): Promise<void> {
    for (const command of this.script.commands ?? []) {
      await commands?.before(command);
      commands?.after(command.id);
    }
  }

  /** Avisa o turno da sessão do roteiro, quando ele diz uma. */
  private reveal(onSession: Turn['onSession']): void {
    if (this.script.session !== undefined) onSession?.(this.script.session);
  }
}
