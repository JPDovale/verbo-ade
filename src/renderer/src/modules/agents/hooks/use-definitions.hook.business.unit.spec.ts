import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useDefinitions } from './use-definitions.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const reviewer = {
  slug: 'reviewer',
  name: 'Revisor',
  description: 'Revisa o código.',
  systemPrompt: 'Revise.',
  runtime: {
    provider: 'codex',
    model: 'gpt-5',
    reasoningEffort: 'high',
    approvalPolicy: 'never',
    sandbox: 'read-only',
  },
} as const;
const broken = {
  scope: 'config',
  path: '/home/u/.imago/agents/x.md',
  message: 'x.md: falta o nome.',
} as const;

describe('useDefinitions', () => {
  test('[AGDEFK-BUS-U01] starts loading, lists the agents once and keeps them with the invalid files', async () => {
    const calls = mainAnswering({ 'agents:list': ok({ agents: [reviewer], invalid: [broken] }) });
    const { result } = renderHook(() => useDefinitions());
    expect(result.current).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        status: 'ready',
        agents: [reviewer],
        invalid: [broken],
      }),
    );
    expect(calls).toStrictEqual([{ channel: 'agents:list', input: {} }]);
  });

  test('[AGDEFK-BUS-U02] a failed list becomes the failed state, with the error', async () => {
    mainAnswering({ 'agents:list': fail({ code: 'agents-unreadable', message: 'Sem pasta.' }) });
    const { result } = renderHook(() => useDefinitions());
    await waitFor(() =>
      expect(result.current).toStrictEqual({
        status: 'failed',
        error: { code: 'agents-unreadable', message: 'Sem pasta.' },
      }),
    );
  });
});
