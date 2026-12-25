import type {
  ModelInfo,
  PermissionUpdate,
  SDKMessage,
  SDKResultSuccess,
} from '@anthropic-ai/claude-agent-sdk';
import { assert, describe, expect, test } from 'vitest';
import type { CommandRunner } from '../../../../../shared/kernel/command';
import { fail } from '../../../../../shared/kernel/result';
import type { Answer, Ask, Turn } from '../../../../../shared/schemas/chat.schema';
import { AgentSdkAdapter, type AgentSdkOptions } from './agent-sdk.adapter';

/** Um runner que não roda nada: os pedidos de permissão não passam pelo CLI. */
const RUNNER: CommandRunner = {
  run: () => Promise.resolve(fail({ code: 'unscripted', message: 'Sem saída.' })),
  start: () => fail({ code: 'unscripted', message: 'Sem programa.' }),
};

async function* stream(messages: readonly SDKMessage[]): AsyncGenerator<SDKMessage> {
  yield* messages;
}

/** O fim de um turno que deu certo. */
const SUCCESS: SDKResultSuccess = {
  type: 'result',
  subtype: 'success',
  is_error: false,
  result: 'ok',
  duration_ms: 1,
  duration_api_ms: 1,
  num_turns: 1,
  stop_reason: null,
  total_cost_usd: 0,
  usage: {
    cache_creation: { ephemeral_1h_input_tokens: 0, ephemeral_5m_input_tokens: 0 },
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    fallback_credit: null,
    inference_geo: 'us',
    input_tokens: 1,
    iterations: [],
    output_tokens: 1,
    output_tokens_details: { thinking_tokens: 0 },
    server_tool_use: { web_fetch_requests: 0, web_search_requests: 0 },
    service_tier: 'standard',
    speed: 'standard',
  },
  modelUsage: {},
  permission_denials: [],
  uuid: '0-0-0-0-1',
  session_id: 's1',
};

/** Um turno de chat no Claude Code, com a pessoa dada. */
function turnOf(ask: Turn['ask']): Turn {
  return {
    prompt: 'Liste os arquivos',
    images: [],
    cwd: '/work',
    runtime: {
      provider: 'claude-code',
      model: 'claude-opus-5-5',
      effort: 'high',
      permissionMode: 'default',
      allowedTools: [],
      disallowedTools: [],
    },
    session: undefined,
    mcp: [],
    onStop: () => {},
    ask,
  };
}

/** Uma pessoa que responde os pedidos com as respostas dadas, na ordem, anotando cada pedido. */
function answering(...answers: Answer[]): { ask: Turn['ask']; asked: Ask[] } {
  const asked: Ask[] = [];
  return {
    ask: (request) => {
      asked.push(request);
      return Promise.resolve(answers[asked.length - 1] ?? { kind: 'permission', decision: 'deny' });
    },
    asked,
  };
}

const SUGGESTIONS: PermissionUpdate[] = [
  {
    type: 'addRules',
    rules: [{ toolName: 'Bash', ruleContent: 'ls:*' }],
    behavior: 'allow',
    destination: 'session',
  },
];

/** O pedido de permissão que o SDK faz ao adapter, com o sinal dado. */
function context(signal: AbortSignal = new AbortController().signal) {
  return {
    signal,
    suggestions: SUGGESTIONS,
    decisionReason: 'Fora da pasta de trabalho.',
    toolUseID: 'tu9',
    requestId: 'r1',
  };
}

/** O `canUseTool` que o adapter passou ao SDK num turno com a pessoa dada. */
async function permitOf(ask: Turn['ask'], extra: Partial<Turn> = {}) {
  const params: Parameters<AgentSdkOptions['query']>[0][] = [];
  const query: AgentSdkOptions['query'] = (input) => {
    params.push(input);
    return stream([SUCCESS]);
  };
  const adapter = new AgentSdkAdapter({
    baseEnv: {},
    longWait: 86_400_000,
    runner: RUNNER,
    query,
    binary: '/bin/claude',
  });
  const turn = { ...turnOf(ask), ...extra };
  await adapter.converse({ home: '/accounts/main', apiKey: undefined }, turn, () => {});
  const permit = params[0]?.options?.canUseTool;
  assert(permit, 'o turno pede permissão pela pessoa');
  return permit;
}

describe('AgentSdkAdapter.converse (permissions)', () => {
  test('[CLAUDE-VAL-U01] asks the person for each permission: once, always in this chat (with the suggestions) or denied', async () => {
    const person = answering(
      { kind: 'permission', decision: 'allow' },
      { kind: 'permission', decision: 'always' },
      { kind: 'permission', decision: 'deny' },
      { kind: 'questions', answers: {} },
    );
    const permit = await permitOf(person.ask);
    const input = { command: 'ls -la' };
    expect(await permit('Bash', input, context())).toStrictEqual({
      behavior: 'allow',
      updatedInput: input,
    });
    expect(await permit('Bash', input, context())).toStrictEqual({
      behavior: 'allow',
      updatedInput: input,
      updatedPermissions: SUGGESTIONS,
    });
    expect(await permit('Write', { file_path: '/work/a.txt' }, context())).toStrictEqual({
      behavior: 'deny',
      message: 'A pessoa negou.',
    });
    expect(
      await permit(
        'Read',
        { file_path: '/a' },
        { toolUseID: 't', requestId: 'r', signal: context().signal },
      ),
    ).toStrictEqual({ behavior: 'deny', message: 'A pessoa negou.' });
    expect(person.asked).toStrictEqual([
      { kind: 'permission', tool: 'Bash', input: 'ls -la', reason: 'Fora da pasta de trabalho.' },
      { kind: 'permission', tool: 'Bash', input: 'ls -la', reason: 'Fora da pasta de trabalho.' },
      {
        kind: 'permission',
        tool: 'Write',
        input: '/work/a.txt',
        reason: 'Fora da pasta de trabalho.',
      },
      { kind: 'permission', tool: 'Read', input: '/a' },
    ]);
  });

  test('[CLAUDE-VAL-U02] the questions of AskUserQuestion go to the person, and the answers come back in the input', async () => {
    const person = answering(
      { kind: 'questions', answers: { 'Qual banco?': 'Postgres' } },
      { kind: 'permission', decision: 'deny' },
    );
    const permit = await permitOf(person.ask);
    const question = {
      question: 'Qual banco?',
      header: 'Banco',
      options: [
        { label: 'Postgres', description: 'Relacional.', preview: 'SELECT 1' },
        { label: 'Redis', description: 'Chave-valor.' },
      ],
      multiSelect: false,
    };
    const input = { questions: [question] };
    expect(await permit('AskUserQuestion', input, context())).toStrictEqual({
      behavior: 'allow',
      updatedInput: { questions: [question], answers: { 'Qual banco?': 'Postgres' } },
    });
    expect(await permit('AskUserQuestion', input, context())).toStrictEqual({
      behavior: 'deny',
      message: 'A pessoa negou.',
    });
    expect(await permit('AskUserQuestion', { questions: [] }, context())).toStrictEqual({
      behavior: 'deny',
      message: 'O Verbo ADE não entendeu as perguntas do Claude Code.',
    });
    const asked = {
      kind: 'questions',
      questions: [
        {
          question: 'Qual banco?',
          header: 'Banco',
          options: [
            { label: 'Postgres', description: 'Relacional.' },
            { label: 'Redis', description: 'Chave-valor.' },
          ],
          multiSelect: false,
        },
      ],
    };
    expect(person.asked).toStrictEqual([asked, asked]);
  });

  test('[CLAUDE-VAL-U03] a request the SDK gives up on is denied, without waiting for the person', async () => {
    const asked: Ask[] = [];
    const permit = await permitOf((request) => {
      asked.push(request);
      return new Promise<Answer>(() => {});
    });
    const late = new AbortController();
    const pending = permit('Bash', { command: 'rm -rf build' }, context(late.signal));
    late.abort();
    const gone = new AbortController();
    gone.abort();
    expect(await pending).toStrictEqual({ behavior: 'deny', message: 'A pessoa negou.' });
    const questions = [{ question: 'Seguir?', header: 'Seguir', options: [], multiSelect: false }];
    expect(await permit('AskUserQuestion', { questions }, context(gone.signal))).toStrictEqual({
      behavior: 'deny',
      message: 'A pessoa negou.',
    });
    expect(await permit('Bash', { command: 'ls' }, context(gone.signal))).toStrictEqual({
      behavior: 'deny',
      message: 'A pessoa negou.',
    });
    expect(asked.map((request) => request.kind)).toStrictEqual([
      'permission',
      'questions',
      'permission',
    ]);
  });

  test('[CLAUDE-VAL-U04] the tools of the app run without asking anyone', async () => {
    const person = answering();
    const permit = await permitOf(person.ask);
    const input = { conversation: 'c1' };
    expect(await permit('mcp__verbo__read_conversation', input, context())).toStrictEqual({
      behavior: 'allow',
      updatedInput: input,
    });
    expect(person.asked).toStrictEqual([]);
  });

  test('[CLAUDE-VAL-U05] a delegated task has its plan refused at once; a chat of the person is still asked', async () => {
    const person = answering();
    const delegated = await permitOf(person.ask, { delegated: true });
    expect(await delegated('ExitPlanMode', { plan: 'x' }, context())).toStrictEqual({
      behavior: 'deny',
      message:
        'Esta é uma tarefa delegada: ninguém aprova planos aqui. Não chame ExitPlanMode de novo; responda com o resultado no texto final.',
    });
    expect(person.asked).toStrictEqual([]);
    const own = await permitOf(person.ask);
    await own('ExitPlanMode', { plan: 'x' }, context());
    expect(person.asked.map((request) => request.kind)).toStrictEqual(['permission']);
  });
});

type QueryParams = Parameters<AgentSdkOptions['query']>[0];

/** Um `query` cuja sessão tem o que é dado (`supportedModels`, ou nada); anota as opções. */
function listing(session: { supportedModels?: () => Promise<ModelInfo[]> }): {
  query: AgentSdkOptions['query'];
  params: QueryParams[];
} {
  const params: QueryParams[] = [];
  const query: AgentSdkOptions['query'] = (input) => {
    params.push(input);
    return Object.assign(stream([]), session);
  };
  return { query, params };
}

function claudeOn(query: AgentSdkOptions['query']): AgentSdkAdapter {
  return new AgentSdkAdapter({
    baseEnv: {},
    longWait: 86_400_000,
    runner: RUNNER,
    query,
    binary: '/bin/claude',
  });
}

const ACCOUNT = { home: '/accounts/main', apiKey: undefined };

/** Uma linha do seletor de modelos do Claude Code, que leva ao modelo dado. */
function row(value: string, displayName: string, resolvedModel: string): ModelInfo {
  return { value, displayName, description: '', resolvedModel };
}

describe('AgentSdkAdapter.models', () => {
  test('[CLAUDE-VAL-U06] lists the models of a session that sends nothing, each by the model it leads to, and the descriptor declares them', async () => {
    const { query, params } = listing({
      supportedModels: () =>
        Promise.resolve([
          row('default', 'Default (recommended)', 'claude-opus-5-5'),
          row('opus', 'Opus 5.6', 'claude-opus-5-6'),
          row('claude-opus-5-5', 'Opus 5.5', 'claude-opus-5-5'),
          { value: 'claude-opus-5-6', displayName: 'Opus 5.6 (again)', description: '' },
          row('fable', 'Fable 5.2', 'claude-fable-5-2'),
        ]),
    });
    const claude = claudeOn(query);
    const models = {
      models: [
        { id: 'claude-opus-5-6', name: 'Opus 5.6' },
        { id: 'claude-opus-5-5', name: 'Opus 5.5' },
        { id: 'claude-fable-5-2', name: 'Fable 5.2' },
      ],
      defaultModel: 'claude-opus-5-5',
    };
    expect(await claude.models(ACCOUNT)).toStrictEqual({ ok: true, value: models });
    expect([claude.descriptor.models, claude.descriptor.defaultModel]).toStrictEqual([
      models.models,
      models.defaultModel,
    ]);
    expect([params[0]?.options?.cwd, params[0]?.options?.settingSources]).toStrictEqual([
      '/accounts/main',
      [],
    ]);
    expect(params[0]?.options?.abortController?.signal.aborted).toBe(true);
  });

  test('[CLAUDE-VAL-U07] a session that cannot list, lists nothing or breaks fails, and the descriptor keeps the models it knew', async () => {
    const silent = claudeOn(listing({}).query);
    const known = silent.descriptor;
    expect(await silent.models(ACCOUNT)).toStrictEqual({
      ok: false,
      error: {
        code: 'models-unavailable',
        message: 'O Claude Code não listou os modelos: nenhum.',
      },
    });
    const only = listing({
      supportedModels: () => Promise.resolve([row('default', 'Default', 'claude-opus-5-5')]),
    });
    expect(await claudeOn(only.query).models(ACCOUNT)).toStrictEqual({
      ok: false,
      error: {
        code: 'models-unavailable',
        message: 'O Claude Code não listou os modelos: nenhum.',
      },
    });
    const broken = listing({ supportedModels: () => Promise.reject(new Error('CLI caiu')) });
    expect(await claudeOn(broken.query).models(ACCOUNT)).toStrictEqual({
      ok: false,
      error: {
        code: 'models-unavailable',
        message: 'O Claude Code não listou os modelos: CLI caiu',
      },
    });
    expect(silent.descriptor).toStrictEqual(known);
  });
});
