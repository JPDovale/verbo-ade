import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Agent, Runtime } from '../../../../../shared/schemas/agent.schema';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { useSeats } from './use-seats.hook';

function mainAnswering(answers: Record<string, unknown>): void {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

const CLAUDE: Runtime = {
  provider: 'claude-code',
  model: 'sonnet',
  effort: 'low',
  permissionMode: 'plan',
  allowedTools: [],
  disallowedTools: [],
};

const CODEX: Runtime = {
  provider: 'codex',
  model: 'gpt-5.5',
  reasoningEffort: 'high',
  approvalPolicy: 'never',
  sandbox: 'workspace-write',
};

const VEGA: Agent = {
  slug: 'vega',
  name: 'Vega',
  description: '',
  runtime: CLAUDE,
  systemPrompt: '',
};
const RIGEL: Agent = {
  slug: 'rigel',
  name: 'Rigel',
  description: '',
  runtime: CODEX,
  systemPrompt: '',
};

const CONNECTIONS: readonly Connection[] = [
  { id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' },
  { id: 'claude-obra', provider: 'claude-code', label: 'Obra', auth: 'subscription' },
  { id: 'codex', provider: 'codex', label: 'Codex', auth: 'subscription' },
];
const READY = { status: 'ready', connections: CONNECTIONS } as const;
const PROJECT = '/home/ana/loja';

describe('useSeats', () => {
  test('[PJSEAK-BUS-U01] in a project, an agent with more than one account of its provider and no choice is pending', async () => {
    mainAnswering({ 'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }) });
    const { result } = renderHook(() => useSeats(PROJECT, [VEGA, RIGEL], READY));
    await waitFor(() => expect(result.current.pending).toStrictEqual(['vega']));
    expect(result.current.all).toStrictEqual([
      {
        agent: VEGA,
        provider: 'claude-code',
        seat: { status: 'pending', options: ['claude-casa', 'claude-obra'] },
      },
      { agent: RIGEL, provider: 'codex', seat: { status: 'ready', connection: 'codex' } },
    ]);
    expect(result.current.connections).toStrictEqual(CONNECTIONS);
  });

  test('[PJSEAK-BUS-U02] the account the person chose, on the provider she chose, is ready', async () => {
    mainAnswering({
      'projects:mine': ok({
        person: 'ana',
        runtimes: { rigel: CLAUDE },
        accounts: { vega: 'claude-obra' },
      }),
    });
    const { result } = renderHook(() => useSeats(PROJECT, [VEGA, RIGEL], READY));
    await waitFor(() => expect(result.current.pending).toStrictEqual(['rigel']));
    expect(result.current.all[0]?.seat).toStrictEqual({
      status: 'ready',
      connection: 'claude-obra',
    });
  });

  test('[PJSEAK-BUS-U03] nothing is pending while the accounts have not arrived, nor outside a project', async () => {
    mainAnswering({ 'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }) });
    const { result } = renderHook(() => useSeats(PROJECT, [VEGA], { status: 'loading' }));
    await waitFor(() => expect(result.current.mine.state.status).toBe('ready'));
    expect(result.current.all).toStrictEqual([]);
    const { result: outside } = renderHook(() => useSeats(undefined, [VEGA], READY));
    expect(outside.current.pending).toStrictEqual([]);
    expect(outside.current.all[0]?.seat.status).toBe('pending');
  });
});
