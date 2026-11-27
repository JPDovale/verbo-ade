import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useMcpCatalog } from './use-mcp-catalog.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

const server = (name: string) => ({
  name,
  transport: 'stdio' as const,
  command: 'npx',
  args: [name],
  env: {},
});

const CONNECTIONS = [
  { id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' },
  { id: 'claude-firma', provider: 'claude-code', label: 'Firma', auth: 'subscription' },
  { id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'subscription' },
];

/** Três contas, cada uma com os seus servidores, e o provedor respondendo as ferramentas dadas. */
function mainWith(tools: unknown): Call[] {
  const calls: Call[] = [];
  const servers: Record<string, unknown[]> = {
    'claude-casa': [server('github'), server('linear')],
    'claude-firma': [server('github'), server('sentry')],
    'codex-trabalho': [server('figma')],
  };
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    const id: unknown = Reflect.get(Object(input), 'id');
    const answers: Record<string, unknown> = {
      'connections:list': ok({ connections: CONNECTIONS }),
      'connections:mcps': ok({ id, servers: servers[String(id)] }),
      'connections:tools': tools,
    };
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

describe('useMcpCatalog', () => {
  test('[AGMCPK-BUS-U01] the servers of every account of the provider, a name only once (the first account)', async () => {
    mainWith(ok({ id: 'claude-casa', servers: [] }));
    const { result } = renderHook(() => useMcpCatalog('claude-code'));
    await waitFor(() =>
      expect(result.current.servers).toStrictEqual([
        { server: server('github'), account: 'claude-casa' },
        { server: server('linear'), account: 'claude-casa' },
        { server: server('sentry'), account: 'claude-firma' },
      ]),
    );
  });

  test('[AGMCPK-BUS-U02] inspecting a server asks its account once and keeps its tools', async () => {
    const calls = mainWith(
      ok({
        id: 'claude-firma',
        servers: [{ server: 'sentry', status: 'connected', tools: [{ name: 'list_errors' }] }],
      }),
    );
    const { result } = renderHook(() => useMcpCatalog('claude-code'));
    await waitFor(() => expect(result.current.servers).toHaveLength(3));
    act(() => result.current.inspect('sentry'));
    expect(result.current.tools).toStrictEqual({ sentry: { status: 'loading' } });
    await waitFor(() =>
      expect(result.current.tools).toStrictEqual({
        sentry: { status: 'ready', tools: [{ name: 'list_errors' }] },
      }),
    );
    act(() => result.current.inspect('sentry'));
    act(() => result.current.inspect('nenhum'));
    expect(calls.filter((call) => call.channel === 'connections:tools')).toStrictEqual([
      { channel: 'connections:tools', input: { id: 'claude-firma' } },
    ]);
  });

  test('[AGMCPK-BUS-U03] a server that did not come up, or a provider that could not list, is a failure with the reason', async () => {
    mainWith(
      ok({
        id: 'claude-casa',
        servers: [{ server: 'github', status: 'failed', detail: 'sem token', tools: [] }],
      }),
    );
    const down = renderHook(() => useMcpCatalog('claude-code'));
    await waitFor(() => expect(down.result.current.servers).toHaveLength(3));
    act(() => down.result.current.inspect('github'));
    await waitFor(() =>
      expect(down.result.current.tools).toStrictEqual({
        github: { status: 'failed', message: 'sem token' },
      }),
    );
    mainWith(fail({ code: 'tools-unavailable', message: 'sem CLI' }));
    const broken = renderHook(() => useMcpCatalog('codex'));
    await waitFor(() => expect(broken.result.current.servers).toHaveLength(1));
    act(() => broken.result.current.inspect('figma'));
    await waitFor(() =>
      expect(broken.result.current.tools).toStrictEqual({
        figma: { status: 'failed', message: 'sem CLI' },
      }),
    );
  });
});
