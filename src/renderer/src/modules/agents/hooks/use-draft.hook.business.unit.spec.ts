import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { STAR_NAMES } from '../../../../../shared/schemas/star.schema';
import { useDraft } from './use-draft.hook';

/** O sorteio sempre na primeira opção, ou sempre na última. */
const FIRST = (): number => 0;
const LAST = (): number => 0.999;

const claude: Agent['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};

/** Um agente que já existe, com o codinome e o nome de arquivo dados. */
function existing(codename: string, slug: string): Agent {
  return {
    slug,
    name: codename,
    description: '',
    codename,
    runtime: claude,
    systemPrompt: '',
  };
}

const NOBODY: readonly Agent[] = [];

/** Vega, com o rosto que o rascunho devolve igual. */
const VEGA: Agent = { ...existing('Vega', 'vega'), avatar: { icon: 'eye', color: 'cyan' } };

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

/** O hook depois que os harnesses chegam do servidor. */
async function settled<T>(hook: T): Promise<T> {
  await act(() => Promise.resolve());
  return hook;
}

describe('useDraft', () => {
  test('[USEDRA-BUS-U01] draws a free star as codename, an icon and a colour, on Opus with high effort', async () => {
    const { result } = await settled(renderHook(() => useDraft([], FIRST)));
    expect(result.current.draft).toStrictEqual({
      codename: 'Acamar',
      name: '',
      description: '',
      icon: 'bot',
      color: 'red',
      prompt: '',
      model: 'claude-opus-5-5',
      effort: 'high',
      mcp: [],
      requestApproval: false,
    });
    expect(result.current.efforts).toStrictEqual(['low', 'medium', 'high', 'xhigh', 'max']);
    expect(result.current.models.map((model) => model.id)).toStrictEqual([
      'claude-fable-5-2',
      'claude-opus-5-5',
      'claude-sonnet-5-5',
      'claude-haiku-5-5',
      'gpt-6.2-sol',
      'gpt-6.2-astra',
      'gpt-6.1-terra',
      'gpt-6-luna',
    ]);
  });

  test('[USEDRA-BUS-U02] the name is required; with it, the file takes the codename', async () => {
    const { result } = await settled(renderHook(() => useDraft([], LAST)));
    expect(result.current.agent).toBe(undefined);
    act(() => result.current.change({ name: 'Zubi' }));
    expect(result.current.agent).toStrictEqual({
      slug: 'zubeneschamali',
      name: 'Zubi',
      description: '',
      codename: 'Zubeneschamali',
      avatar: { icon: 'zap', color: 'rose' },
      runtime: claude,
      systemPrompt: '',
    });
  });

  test('[USEDRA-BUS-U03] skips the stars already taken, as codename or as file name', async () => {
    const agents = [existing('Acamar', 'acamar'), existing('Vega', 'achernar')];
    const { result } = await settled(renderHook(() => useDraft(agents, FIRST)));
    expect(result.current.draft.codename).toBe('Achird');
  });

  test('[USEDRA-BUS-U04] the changes reach the agent, trimmed, with the name the user gave', async () => {
    const { result } = await settled(renderHook(() => useDraft([], FIRST)));
    act(() =>
      result.current.change({ name: ' Revisora ', prompt: ' Revisa PRs. ', icon: 'flower' }),
    );
    act(() => result.current.change({ color: 'coral', effort: 'max' }));
    expect(result.current.agent).toStrictEqual({
      slug: 'acamar',
      name: 'Revisora',
      description: '',
      codename: 'Acamar',
      avatar: { icon: 'flower', color: 'coral' },
      runtime: { ...claude, effort: 'max' },
      systemPrompt: 'Revisa PRs.',
    });
  });

  test('[USEDRA-BUS-U05] a Codex model runs on Codex, keeping the effort it also accepts', async () => {
    const { result } = await settled(renderHook(() => useDraft([], FIRST)));
    act(() => result.current.change({ name: 'Codexa' }));
    act(() => result.current.chooseModel('gpt-6.2-sol'));
    expect(result.current.efforts).toStrictEqual([
      'minimal',
      'low',
      'medium',
      'high',
      'xhigh',
      'max',
    ]);
    expect(result.current.agent?.runtime).toStrictEqual({
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'high',
      approvalPolicy: 'on-request',
      sandbox: 'workspace-write',
      networkAccess: false,
      webSearch: 'disabled',
    });
  });

  test('[USEDRA-BUS-U06] an effort the new model does not accept falls back to medium', async () => {
    const { result } = await settled(renderHook(() => useDraft([], FIRST)));
    act(() => result.current.change({ name: 'Luna' }));
    act(() => result.current.chooseModel('gpt-6-luna'));
    act(() => result.current.change({ effort: 'minimal' }));
    act(() => result.current.chooseModel('claude-haiku-5-5'));
    expect(result.current.draft.effort).toBe('medium');
    expect(result.current.agent?.runtime).toStrictEqual({
      ...claude,
      model: 'claude-haiku-5-5',
      effort: 'medium',
    });
  });

  test('[USEDRA-BUS-U07] reroll draws another free star, never the current one', async () => {
    const { result } = await settled(
      renderHook(() => useDraft([existing('Achernar', 'achernar')], FIRST)),
    );
    act(() => result.current.reroll());
    expect(result.current.draft.codename).toBe('Achird');
    act(() => result.current.reroll());
    expect(result.current.draft.codename).toBe('Acamar');
  });

  test('[USEDRA-BUS-U08] with every star taken there is no codename and no agent to save', async () => {
    const agents = STAR_NAMES.map((star) => existing(star, star.toLowerCase()));
    const { result } = await settled(renderHook(() => useDraft(agents, FIRST)));
    act(() => result.current.reroll());
    expect(result.current.draft.codename).toBe('');
    expect(result.current.agent).toBe(undefined);
  });

  test('[USEDRA-BUS-U09] restart draws everything again, among the stars free now', async () => {
    const { result } = await settled(renderHook(() => useDraft([], FIRST)));
    act(() => result.current.change({ name: 'Revisora', prompt: 'Revisa.', color: 'mint' }));
    act(() => result.current.chooseModel('gpt-6-luna'));
    act(() => result.current.restart());
    expect(result.current.draft).toStrictEqual({
      codename: 'Acamar',
      name: '',
      description: '',
      icon: 'bot',
      color: 'red',
      prompt: '',
      model: 'claude-opus-5-5',
      effort: 'high',
      mcp: [],
      requestApproval: false,
    });
  });

  test('[USEDRA-BUS-U10] chooseEffort takes only an effort the model accepts', async () => {
    const { result } = await settled(renderHook(() => useDraft([], FIRST)));
    act(() => result.current.chooseEffort('minimal'));
    expect(result.current.draft.effort).toBe('high');
    act(() => result.current.chooseEffort('low'));
    expect(result.current.draft.effort).toBe('low');
  });

  test('[USEDRA-BUS-U11] only the models of connected providers count; with none, there is no agent', async () => {
    const codex = await settled(renderHook(() => useDraft([], FIRST, ['codex'])));
    act(() => codex.result.current.change({ name: 'Codexa' }));
    expect(codex.result.current.models.map((model) => model.provider)).toStrictEqual([
      'codex',
      'codex',
      'codex',
      'codex',
    ]);
    expect(codex.result.current.draft.model).toBe('gpt-6.2-sol');
    act(() => codex.result.current.chooseModel('claude-opus-5-5'));
    expect(codex.result.current.agent?.runtime.model).toBe('gpt-6.2-sol');
    const none = await settled(renderHook(() => useDraft([], FIRST, [])));
    expect(none.result.current.agent).toBe(undefined);
  });

  test('[USEDRA-BUS-U12] the runtime exists without a name, as soon as a connected model is chosen', async () => {
    const { result } = await settled(renderHook(() => useDraft([], FIRST, ['codex'])));
    act(() => result.current.chooseEffort('xhigh'));
    act(() => result.current.permissions.choose(ScriptedMock.setting('sandbox'), 'read-only'));
    expect(result.current.agent).toBe(undefined);
    expect(result.current.runtime).toStrictEqual({
      provider: 'codex',
      model: 'gpt-6.2-sol',
      reasoningEffort: 'xhigh',
      approvalPolicy: 'on-request',
      sandbox: 'read-only',
      networkAccess: false,
      webSearch: 'disabled',
    });
    const none = await settled(renderHook(() => useDraft([], FIRST, [])));
    expect(none.result.current.runtime).toBe(undefined);
  });

  test('[USEDRA-BUS-U13] the MCP servers given go into the agent; another provider clears them', async () => {
    const { result } = await settled(renderHook(() => useDraft([], FIRST)));
    const mcp = [{ server: 'github' }, { server: 'linear', tools: ['create_issue'] }];
    act(() => result.current.change({ name: 'Revisora', mcp }));
    expect(result.current.agent?.mcp).toStrictEqual(mcp);
    act(() => result.current.chooseModel('claude-sonnet-5-5'));
    expect(result.current.draft.mcp).toStrictEqual(mcp);
    act(() => result.current.chooseModel('gpt-6-luna'));
    expect(result.current.draft.mcp).toStrictEqual([]);
    expect(Object.keys(result.current.agent ?? {})).toStrictEqual([
      'slug',
      'name',
      'description',
      'codename',
      'avatar',
      'runtime',
      'systemPrompt',
    ]);
  });

  test('[USEDRA-BUS-U14] a codename that an agent of the space already uses gives way to a free one', async () => {
    const { result, rerender } = await settled(
      renderHook(({ agents }) => useDraft(agents, () => 0), {
        initialProps: { agents: NOBODY },
      }),
    );
    expect(result.current.draft.codename).toBe('Acamar');
    rerender({
      agents: [
        {
          slug: 'acamar',
          name: 'Acamar',
          description: '',
          runtime: {
            provider: 'claude-code',
            model: 'claude-opus-5-5',
            effort: 'high',
            permissionMode: 'default',
            allowedTools: [],
            disallowedTools: [],
          },
          systemPrompt: '',
        },
      ],
    });
    expect(result.current.draft.codename).toBe('Achernar');
  });

  test('[USEDRA-BUS-U15] editing an agent, starts from what it has: name, description, look, prompt, model, effort, permissions and MCPs', async () => {
    const agent: Agent = {
      ...existing('Vega', 'vega'),
      name: 'Revisora',
      description: 'Revisa diffs.',
      avatar: { icon: 'eye', color: 'cyan' },
      runtime: {
        ...claude,
        model: 'claude-sonnet-5-5',
        effort: 'xhigh',
        permissionMode: 'acceptEdits',
        allowedTools: ['Read', 'mcp__github__list'],
        disallowedTools: ['Bash'],
      },
      systemPrompt: '# Revisora',
      mcp: [{ server: 'github', tools: ['list'] }],
      evals: [{ name: 'Lint', script: 'evals/lint.sh' }],
    };
    const { result } = await settled(renderHook(() => useDraft([agent], FIRST, undefined, agent)));
    expect(result.current.draft).toStrictEqual({
      codename: 'Vega',
      name: 'Revisora',
      description: 'Revisa diffs.',
      icon: 'eye',
      color: 'cyan',
      prompt: '# Revisora',
      model: 'claude-sonnet-5-5',
      effort: 'xhigh',
      mcp: [{ server: 'github', tools: ['list'] }],
      requestApproval: false,
    });
    expect(result.current.pristine).toBe(true);
    expect(result.current.agent).toStrictEqual(agent);
    act(() => result.current.reroll());
    expect(result.current.draft.codename).toBe('Vega');
    act(() => result.current.change({ name: 'Revisora chefe', description: '' }));
    expect(result.current.pristine).toBe(false);
    expect(result.current.agent).toStrictEqual({
      ...agent,
      name: 'Revisora chefe',
      description: '',
    });
    act(() => result.current.restart());
    expect(result.current.pristine).toBe(true);
    expect(result.current.agent).toStrictEqual(agent);
  });

  test('[USEDRA-BUS-U16] editing an agent on a model the app does not know keeps its runtime until another is chosen', async () => {
    const agent: Agent = {
      ...existing('Vega', 'vega'),
      runtime: { ...claude, model: 'claude-futuro-9' },
    };
    const { result } = await settled(renderHook(() => useDraft([agent], FIRST, undefined, agent)));
    expect(result.current.agent?.runtime).toStrictEqual(agent.runtime);
    act(() => result.current.change({ name: 'Outra' }));
    expect(result.current.agent?.runtime).toStrictEqual(agent.runtime);
    act(() => result.current.chooseModel('claude-haiku-5-5'));
    expect(result.current.agent?.runtime.model).toBe('claude-haiku-5-5');
  });

  test('[USEDRA-BUS-U17] editing an agent that asks for approvals as a delegated task starts with the option on, and keeps it', async () => {
    const agent: Agent = { ...VEGA, requestApproval: true };
    const { result } = await settled(renderHook(() => useDraft([agent], FIRST, undefined, agent)));
    expect(result.current.draft.requestApproval).toBe(true);
    expect(result.current.agent).toStrictEqual(agent);
  });

  test('[USEDRA-BUS-U18] turning the option off takes the key out of the saved agent, and turning it on writes it', async () => {
    const agent: Agent = { ...VEGA, requestApproval: true };
    const { result } = await settled(renderHook(() => useDraft([agent], FIRST, undefined, agent)));
    act(() => result.current.change({ requestApproval: false }));
    expect(result.current.draft.requestApproval).toBe(false);
    expect(result.current.agent).toStrictEqual(VEGA);
    act(() => result.current.change({ requestApproval: true }));
    expect(result.current.agent).toStrictEqual(agent);
  });

  test('[USEDRA-BUS-U19] a new draft starts with the option off, and the agent goes without the key', async () => {
    const { result } = await settled(renderHook(() => useDraft([], LAST)));
    expect(result.current.draft.requestApproval).toBe(false);
    act(() => result.current.change({ name: 'Zubi' }));
    expect(result.current.agent).toStrictEqual({
      slug: 'zubeneschamali',
      name: 'Zubi',
      description: '',
      codename: 'Zubeneschamali',
      avatar: { icon: 'zap', color: 'rose' },
      runtime: claude,
      systemPrompt: '',
    });
  });
});
