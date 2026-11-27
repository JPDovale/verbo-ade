import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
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

describe('useDraft', () => {
  test('[USEDRA-BUS-U01] draws a free star as codename, a body and a colour, on Opus with high effort', () => {
    const { result } = renderHook(() => useDraft([], FIRST));
    expect(result.current.draft).toStrictEqual({
      codename: 'Acamar',
      name: '',
      shape: 'classic',
      color: 'red',
      prompt: '',
      model: 'claude-opus-5-5',
      effort: 'high',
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

  test('[USEDRA-BUS-U02] the agent takes the codename as name and file when no name is given', () => {
    const { result } = renderHook(() => useDraft([], LAST));
    expect(result.current.agent).toStrictEqual({
      slug: 'zubeneschamali',
      name: 'Zubeneschamali',
      description: '',
      codename: 'Zubeneschamali',
      avatar: { shape: 'flower', color: 'rose' },
      runtime: claude,
      systemPrompt: '',
    });
  });

  test('[USEDRA-BUS-U03] skips the stars already taken, as codename or as file name', () => {
    const agents = [existing('Acamar', 'acamar'), existing('Vega', 'achernar')];
    const { result } = renderHook(() => useDraft(agents, FIRST));
    expect(result.current.draft.codename).toBe('Achird');
  });

  test('[USEDRA-BUS-U04] the changes reach the agent, trimmed, with the name the user gave', () => {
    const { result } = renderHook(() => useDraft([], FIRST));
    act(() =>
      result.current.change({ name: ' Revisora ', prompt: ' Revisa PRs. ', shape: 'flower' }),
    );
    act(() => result.current.change({ color: 'coral' }));
    act(() => result.current.chooseEffort('max'));
    expect(result.current.agent).toStrictEqual({
      slug: 'acamar',
      name: 'Revisora',
      description: '',
      codename: 'Acamar',
      avatar: { shape: 'flower', color: 'coral' },
      runtime: { ...claude, effort: 'max' },
      systemPrompt: 'Revisa PRs.',
    });
  });

  test('[USEDRA-BUS-U05] a Codex model runs on Codex, keeping the effort it also accepts', () => {
    const { result } = renderHook(() => useDraft([], FIRST));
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

  test('[USEDRA-BUS-U06] an effort the new model does not accept falls back to medium', () => {
    const { result } = renderHook(() => useDraft([], FIRST));
    act(() => result.current.chooseModel('gpt-6-luna'));
    act(() => result.current.chooseEffort('minimal'));
    act(() => result.current.chooseModel('claude-haiku-5-5'));
    expect(result.current.draft.effort).toBe('medium');
    expect(result.current.agent?.runtime).toStrictEqual({
      ...claude,
      model: 'claude-haiku-5-5',
      effort: 'medium',
    });
  });

  test('[USEDRA-BUS-U07] reroll draws another free star, never the current one', () => {
    const { result } = renderHook(() => useDraft([existing('Achernar', 'achernar')], FIRST));
    act(() => result.current.reroll());
    expect(result.current.draft.codename).toBe('Achird');
    act(() => result.current.reroll());
    expect(result.current.draft.codename).toBe('Acamar');
  });

  test('[USEDRA-BUS-U08] with every star taken there is no codename and no agent to save', () => {
    const agents = STAR_NAMES.map((star) => existing(star, star.toLowerCase()));
    const { result } = renderHook(() => useDraft(agents, FIRST));
    act(() => result.current.reroll());
    expect(result.current.draft.codename).toBe('');
    expect(result.current.agent).toBe(undefined);
  });

  test('[USEDRA-BUS-U09] restart draws everything again, among the stars free now', () => {
    const { result } = renderHook(() => useDraft([], FIRST));
    act(() => result.current.change({ name: 'Revisora', prompt: 'Revisa.', color: 'mint' }));
    act(() => result.current.chooseModel('gpt-6-luna'));
    act(() => result.current.restart());
    expect(result.current.draft).toStrictEqual({
      codename: 'Acamar',
      name: '',
      shape: 'classic',
      color: 'red',
      prompt: '',
      model: 'claude-opus-5-5',
      effort: 'high',
    });
  });

  test('[USEDRA-BUS-U10] chooseEffort takes only an effort the model accepts', () => {
    const { result } = renderHook(() => useDraft([], FIRST));
    act(() => result.current.chooseEffort('minimal'));
    expect(result.current.draft.effort).toBe('high');
    act(() => result.current.chooseEffort('low'));
    expect(result.current.draft.effort).toBe('low');
  });
});
