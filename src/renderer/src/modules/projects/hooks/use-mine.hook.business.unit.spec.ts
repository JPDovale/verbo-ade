import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Runtime } from '../../../../../shared/schemas/agent.schema';
import { useMine } from './use-mine.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const CODEX: Runtime = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'never',
  sandbox: 'workspace-write',
};
const PROJECT = '/home/ana/loja';

describe('useMine', () => {
  test('[PJMINK-BUS-U01] outside a project there is nothing to read, and nothing to choose', async () => {
    const calls = mainAnswering({});
    const { result } = renderHook(() => useMine());
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        person: null,
        runtimes: {},
        accounts: {},
      }),
    );
    expect(await act(() => result.current.choose('vega', CODEX))).toBe(undefined);
    expect(await act(() => result.current.pick('vega', 'codex-obra'))).toBe(undefined);
    expect(calls).toStrictEqual([]);
  });

  test('[PJMINK-BUS-U02] in a project, reads the file of the person and chooses again', async () => {
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'projects:choose': ok({ runtimes: { vega: CODEX } }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useMine(PROJECT));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({
        status: 'ready',
        person: 'ana',
        runtimes: {},
        accounts: {},
      }),
    );
    answers['projects:mine'] = ok({ person: 'ana', runtimes: { vega: CODEX }, accounts: {} });
    expect(await act(() => result.current.choose('vega', CODEX))).toBe(undefined);
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      person: 'ana',
      runtimes: { vega: CODEX },
      accounts: {},
    });
    expect(calls[1]).toStrictEqual({
      channel: 'projects:choose',
      input: { path: PROJECT, agent: 'vega', runtime: CODEX },
    });
  });

  test('[PJMINK-BUS-U03] a failed read is the failed state, and a refused choice hands back the error', async () => {
    const refused = { code: 'no-person', message: 'Configure o user.name.' };
    mainAnswering({ 'projects:mine': fail(refused), 'projects:choose': fail(refused) });
    const { result } = renderHook(() => useMine(PROJECT));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', error: refused }),
    );
    expect(await act(() => result.current.choose('vega', null))).toStrictEqual(refused);
  });

  test('[PJMINK-BUS-U04] in a project, picks the account of an agent and reads the file again', async () => {
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'projects:pick': ok({ accounts: { vega: 'codex-obra' } }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useMine(PROJECT));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    answers['projects:mine'] = ok({
      person: 'ana',
      runtimes: {},
      accounts: { vega: 'codex-obra' },
    });
    expect(await act(() => result.current.pick('vega', 'codex-obra'))).toBe(undefined);
    expect(result.current.state).toStrictEqual({
      status: 'ready',
      person: 'ana',
      runtimes: {},
      accounts: { vega: 'codex-obra' },
    });
    expect(calls[1]).toStrictEqual({
      channel: 'projects:pick',
      input: { path: PROJECT, agent: 'vega', connection: 'codex-obra' },
    });
  });

  test('[PJMINK-BUS-U05] a refused pick hands back the error', async () => {
    const refused = { code: 'provider-mismatch', message: 'Vega roda no claude-code.' };
    mainAnswering({
      'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
      'projects:pick': fail(refused),
    });
    const { result } = renderHook(() => useMine(PROJECT));
    await waitFor(() => expect(result.current.state.status).toBe('ready'));
    expect(await act(() => result.current.pick('vega', 'codex'))).toStrictEqual(refused);
  });
});
