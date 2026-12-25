import { connectionsContract } from '../../../../../shared/contracts/connections.contract';
import type { Invoke } from '../../../../../shared/kernel/bridge';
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
import type { CommandGate } from '../../../../../shared/schemas/command.schema';
import type { Tokens } from '../../../../../shared/schemas/tokens.schema';
import type {
  AccountEnvironment,
  Question,
  Quota,
  SignInStatus,
} from '../../../../../shared/schemas/connection.schema';
import type {
  HarnessDescriptor,
  HarnessModels,
} from '../../../../../shared/schemas/harness.schema';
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

/** Um harness como o Claude Code se declara: o padrão dos dublês. */
const CLAUDE_LIKE: HarnessDescriptor = {
  id: 'claude-code',
  label: 'Claude Code',
  models: [
    { id: 'claude-fable-5-2', name: 'Fable 5.2' },
    { id: 'claude-opus-5-5', name: 'Opus 5.5' },
    { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5' },
    { id: 'claude-haiku-5-5', name: 'Haiku 5.5' },
  ],
  defaultModel: 'claude-opus-5-5',
  effort: { key: 'effort', options: ['low', 'medium', 'high', 'xhigh', 'max'], default: 'medium' },
  settings: [
    {
      key: 'permissionMode',
      kind: 'choice',
      options: ['default', 'acceptEdits', 'plan', 'dontAsk', 'auto', 'bypassPermissions'],
      default: 'default',
      composer: true,
    },
  ],
  rules: {
    allow: 'allowedTools',
    deny: 'disallowedTools',
    tools: [
      'Read',
      'Glob',
      'Grep',
      'Edit',
      'Write',
      'NotebookEdit',
      'Bash',
      'WebFetch',
      'WebSearch',
      'Agent',
      'TodoWrite',
    ],
  },
  shell: ['Bash'],
  crew: true,
  autonomy: [
    { level: 'full', settings: { permissionMode: 'bypassPermissions' } },
    { level: 'plan', settings: { permissionMode: 'plan' } },
    { level: 'auto', settings: { permissionMode: 'auto' } },
    { level: 'auto', settings: { permissionMode: 'dontAsk' } },
    { level: 'edits', settings: { permissionMode: 'acceptEdits' } },
    { level: 'ask', settings: { permissionMode: 'default' } },
  ],
};

/** Um harness como o Codex se declara. */
const CODEX_LIKE: HarnessDescriptor = {
  id: 'codex',
  label: 'Codex',
  models: [
    { id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' },
    { id: 'gpt-6.2-astra', name: 'GPT-6.2 Astra' },
    { id: 'gpt-6.1-terra', name: 'GPT-6.1 Terra' },
    { id: 'gpt-6-luna', name: 'GPT-6 Luna' },
  ],
  defaultModel: 'gpt-6.2-sol',
  effort: {
    key: 'reasoningEffort',
    options: ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'],
    default: 'medium',
  },
  settings: [
    {
      key: 'approvalPolicy',
      kind: 'choice',
      options: ['untrusted', 'on-failure', 'on-request', 'never'],
      default: 'on-request',
      composer: true,
    },
    {
      key: 'sandbox',
      kind: 'choice',
      options: ['read-only', 'workspace-write', 'danger-full-access'],
      default: 'workspace-write',
      composer: true,
    },
    {
      key: 'networkAccess',
      kind: 'switch',
      options: ['off', 'on'],
      default: 'off',
      composer: false,
    },
    {
      key: 'webSearch',
      kind: 'choice',
      options: ['disabled', 'cached', 'live'],
      default: 'disabled',
      composer: false,
    },
  ],
  shell: ['command'],
  crew: false,
  autonomy: [
    {
      level: 'plan',
      settings: { approvalPolicy: 'never', sandbox: 'read-only' },
      match: { sandbox: ['read-only'] },
    },
    {
      level: 'ask',
      settings: { approvalPolicy: 'untrusted', sandbox: 'workspace-write' },
      match: { approvalPolicy: ['untrusted', 'on-failure', 'on-request'] },
    },
    {
      level: 'full',
      settings: { approvalPolicy: 'never', sandbox: 'danger-full-access' },
      match: { sandbox: ['danger-full-access'] },
    },
    {
      level: 'edits',
      settings: { approvalPolicy: 'on-request', sandbox: 'workspace-write' },
    },
    { level: 'auto', settings: { approvalPolicy: 'never', sandbox: 'workspace-write' } },
  ],
};

/** O descritor de um dublê: o de um dos harnesses de verdade, ou um mínimo com o id dado. */
function describedAs(id: string): HarnessDescriptor {
  if (id === CLAUDE_LIKE.id) return CLAUDE_LIKE;
  if (id === CODEX_LIKE.id) return CODEX_LIKE;
  return { ...CLAUDE_LIKE, id, label: id, rules: undefined, crew: false };
}

/**
 * Responde o roteiro recebido e anota cada chamada (o método, a conta e a pergunta). Declara-se como
 * o harness do roteiro (`harness`, o id; sem ele, como o Claude Code), e `ScriptedMock.harnesses` são
 * os descritores que as specs da interface usam.
 */
export class ScriptedMock extends HarnessProvider {
  /** Os dois harnesses como os adapters se declaram, para as specs que montam a interface. */
  static readonly harnesses: readonly HarnessDescriptor[] = [CLAUDE_LIKE, CODEX_LIKE];

  /** O harness com regras por ferramenta (o primeiro). */
  static readonly claude: HarnessDescriptor = CLAUDE_LIKE;

  /** O harness sem regras por ferramenta (o segundo). */
  static readonly codex: HarnessDescriptor = CODEX_LIKE;

  /** Uma escolha de um dos dois harnesses pela chave dela no runtime (as chaves não se repetem). */
  static setting(key: string): HarnessDescriptor['settings'][number] {
    const setting = ScriptedMock.harnesses
      .flatMap((harness) => harness.settings)
      .find((one) => one.key === key);
    if (!setting) throw new Error(`Nenhum harness do mock declara ${key}.`);
    return setting;
  }

  /**
   * A ponte da interface com estes harnesses: `connections:harnesses` responde os descritores, e o
   * resto vai para `invoke` (sem ele, nenhuma resposta). Assim a spec só anota o que é dela.
   */
  static answering(invoke: Invoke = () => Promise.resolve()): Invoke {
    return (channel, input) =>
      channel === connectionsContract.harnesses.channel
        ? Promise.resolve(ok({ harnesses: ScriptedMock.harnesses }))
        : invoke(channel, input);
  }

  /** O que o dublê declara: o descritor do harness, com os modelos que ele listou por último. */
  get descriptor(): HarnessDescriptor {
    return this.listed === undefined ? this.declared : { ...this.declared, ...this.listed };
  }

  private readonly declared: HarnessDescriptor;

  private listed: HarnessModels | undefined;

  readonly calls: {
    readonly method: 'status' | 'login' | 'ask' | 'converse' | 'usage' | 'tools' | 'models';
    readonly account: AccountEnvironment;
    readonly remote?: boolean;
    readonly question?: Question;
    readonly turn?: Omit<
      Turn,
      'onStop' | 'ask' | 'calls' | 'onSession' | 'onTokens' | 'onSteer' | 'commands'
    >;
    readonly servers?: readonly McpServer[];
  }[] = [];

  /** O que a pessoa respondeu a cada pedido do roteiro, na ordem. */
  readonly answers: Answer[] = [];

  /** Quantas vezes alguém interrompeu um turno (pela função que o turno recebeu). */
  stops = 0;

  constructor(
    private readonly script: {
      /** O id do harness que o dublê finge ser (sem ele, o Claude Code). */
      readonly harness?: string;
      readonly status?: Result<SignInStatus, AppError>;
      readonly login?: Result<SignInFlow, AppError>;
      readonly ask?: Result<string, AppError>;
      /** Os servidores MCP como o provedor os vê (sem roteiro, nenhum). */
      readonly tools?: Result<McpInventory[], AppError>;
      /** O que o turno pede à pessoa antes de emitir os eventos, um pedido por vez. */
      readonly asks?: readonly Ask[];
      /** Os comandos de shell que o turno roda, cada um pela fila de comandos do turno. */
      readonly commands?: readonly Parameters<CommandGate['before']>[0][];
      /** As tarefas que o turno delega (pela ferramenta de delegar); a resposta vira texto. */
      readonly opens?: readonly { agent: string; task: string; conversation?: string }[];
      /** Os modelos que o harness lista (sem roteiro, os do descritor). */
      readonly models?: Result<HarnessModels, AppError>;
      /** O uso do plano (sem roteiro, tudo bem e sem janelas). */
      readonly usage?: Result<Quota, AppError>;
      /** A sessão que o provedor conhece logo ao começar (avisada ao turno antes dos eventos). */
      readonly session?: string;
      /** Os eventos que o turno emite, na ordem. */
      readonly events?: readonly TurnEvent[];
      /** O consumo que o provedor informa ao turno (sem ele, nenhum). */
      readonly tokens?: Tokens;
      readonly outcome?: Result<TurnOutcome, AppError>;
      /** Antes de terminar, o turno espera esta promessa (para testar o que acontece enquanto roda). */
      readonly hold?: Promise<void>;
    } = {},
  ) {
    super();
    this.declared = describedAs(script.harness ?? CLAUDE_LIKE.id);
  }

  override models(account: AccountEnvironment): Promise<Result<HarnessModels, AppError>> {
    this.calls.push({ method: 'models', account });
    const { models, defaultModel } = this.declared;
    const listed = this.script.models ?? ok({ models, defaultModel });
    if (listed.ok) this.listed = listed.value;
    return Promise.resolve(listed);
  }

  override status(account: AccountEnvironment): Promise<Result<SignInStatus, AppError>> {
    this.calls.push({ method: 'status', account });
    return Promise.resolve(this.script.status ?? ok({ signedIn: true, detail: 'Conectado.' }));
  }

  override login(
    account: AccountEnvironment,
    remote: boolean,
  ): Promise<Result<SignInFlow, AppError>> {
    this.calls.push({ method: 'login', account, remote });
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
    const { onStop, ask, calls, onSession, onTokens, onSteer: _steer, commands, ...rest } = turn;
    this.calls.push({ method: 'converse', account, turn: rest });
    onStop(() => {
      this.stops += 1;
    });
    for (const request of this.script.asks ?? []) this.answers.push(await ask(request));
    if (this.script.commands !== undefined) await this.queue(commands);
    for (const call of this.script.opens ?? [])
      emit({ type: 'text', text: (await calls?.start(call)) ?? 'sem agentes' });
    this.reveal(onSession, onTokens);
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

  /** Avisa o turno da sessão e do consumo do roteiro, quando ele diz. */
  private reveal(onSession: Turn['onSession'], onTokens: Turn['onTokens']): void {
    if (this.script.session !== undefined) onSession?.(this.script.session);
    if (this.script.tokens !== undefined) onTokens?.(this.script.tokens);
  }
}
