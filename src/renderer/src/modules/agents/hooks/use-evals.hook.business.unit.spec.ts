import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useEvals } from './use-evals.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const DEV: Agent = {
  slug: 'dev',
  name: 'Dev',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'acceptEdits',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
  evals: [{ name: 'Lint', script: 'evals/lint.sh' }],
};

describe('useEvals', () => {
  test('[USEEVL-BUS-U01] reads the scripts of the agent, and starts with its evals and the default rounds', async () => {
    const calls = mainAnswering({
      'agents:scripts': ok({ scripts: { 'lint.sh': 'pnpm lint\n' } }),
    });
    const { result } = renderHook(() => useEvals(DEV, '/repos/loja', () => Promise.resolve(null)));
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.draft).toStrictEqual({
      evals: [{ name: 'Lint', script: 'evals/lint.sh' }],
      scripts: { 'lint.sh': 'pnpm lint\n' },
      attempts: 3,
    });
    expect([result.current.dirty, result.current.error]).toStrictEqual([false, null]);
    expect(calls).toStrictEqual([
      { channel: 'agents:scripts', input: { slug: 'dev', project: '/repos/loja' } },
    ]);
  });

  test('[USEEVL-BUS-U02] adding a script, a suite, editing, removing and the rounds change the draft; a repeated name is ignored', async () => {
    mainAnswering({ 'agents:scripts': ok({ scripts: { 'lint.sh': 'pnpm lint\n' } }) });
    const { result } = renderHook(() => useEvals(DEV, undefined, () => Promise.resolve(null)));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.add({ kind: 'script', name: 'Tipos e lint', text: 'tsc\n' }));
    act(() => result.current.add({ kind: 'suite', name: 'Unitários', suite: ' unit ' }));
    act(() => result.current.add({ kind: 'suite', name: 'Lint', suite: 'x' }));
    act(() => result.current.editScript('lint.sh', 'pnpm lint --max-warnings 0\n'));
    act(() => result.current.remove('Unitários'));
    act(() => result.current.setAttempts(12));
    expect(result.current.draft).toStrictEqual({
      evals: [
        { name: 'Lint', script: 'evals/lint.sh' },
        { name: 'Tipos e lint', script: 'evals/tipos-e-lint.sh' },
      ],
      scripts: { 'lint.sh': 'pnpm lint --max-warnings 0\n', 'tipos-e-lint.sh': 'tsc\n' },
      attempts: 10,
    });
    expect(result.current.dirty).toBe(true);
  });

  test('[USEEVL-BUS-U03] saving hands the agent and only the scripts in use; a refusal shows why and keeps the draft', async () => {
    mainAnswering({
      'agents:scripts': ok({ scripts: { 'lint.sh': 'pnpm lint\n', 'velho.sh': 'x' } }),
    });
    const saved: unknown[] = [];
    const answers: (string | null)[] = ['O disco recusou.', null];
    const { result } = renderHook(() =>
      useEvals(DEV, undefined, (agent, scripts) => {
        saved.push([agent.evals, agent.attempts, scripts]);
        return Promise.resolve(answers.shift() ?? null);
      }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => result.current.setAttempts(2));
    await act(() => result.current.save());
    expect([result.current.error, result.current.saved, result.current.dirty]).toStrictEqual([
      'O disco recusou.',
      false,
      true,
    ]);
    await act(() => result.current.save());
    expect([result.current.error, result.current.saved, result.current.dirty]).toStrictEqual([
      null,
      true,
      false,
    ]);
    expect(saved[1]).toStrictEqual([
      [{ name: 'Lint', script: 'evals/lint.sh' }],
      2,
      { 'lint.sh': 'pnpm lint\n' },
    ]);
  });

  test('[USEEVL-BUS-U04] scripts that do not come say why, and the draft starts empty of them', async () => {
    mainAnswering({ 'agents:scripts': fail({ code: 'not-found', message: 'Sem agente.' }) });
    const { result } = renderHook(() =>
      useEvals({ ...DEV, evals: undefined, attempts: 5 }, undefined, () => Promise.resolve(null)),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect([result.current.error, result.current.draft]).toStrictEqual([
      'Sem agente.',
      { evals: [], scripts: {}, attempts: 5 },
    ]);
  });
});
