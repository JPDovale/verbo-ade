import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { useMcps, type McpForm } from './use-mcps.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, (input: unknown) => unknown>): Call[] {
  const calls: Call[] = [];
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]?.(input));
  });
  return calls;
}

const LINEAR = {
  name: 'linear',
  transport: 'http' as const,
  url: 'https://mcp.linear.app/mcp',
  headers: {},
};

const FORM: McpForm = {
  name: 'github',
  transport: 'stdio',
  command: 'npx -y "@scope/server github"',
  env: 'GITHUB_TOKEN=ghp-1\n\n  DEBUG = 1 ',
  url: '',
  headers: '',
};

/** O `configure` devolve o que recebeu. */
const echo = (input: unknown): unknown => ok(input);

describe('useMcps', () => {
  test('[STMCPK-BUS-U01] reads the servers of the account; a server from the form joins them, the line split into command and arguments', async () => {
    const calls = mainAnswering({
      'connections:mcps': () => ok({ id: 'claude-casa', servers: [LINEAR] }),
      'connections:configure': echo,
    });
    const { result } = renderHook(() => useMcps('claude-casa'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', servers: [LINEAR] }),
    );
    expect(await act(() => result.current.add(FORM))).toBe(undefined);
    const github = {
      name: 'github',
      transport: 'stdio',
      command: 'npx',
      args: ['-y', '@scope/server github'],
      env: { GITHUB_TOKEN: 'ghp-1', DEBUG: '1' },
    };
    expect(calls.at(-1)).toStrictEqual({
      channel: 'connections:configure',
      input: { id: 'claude-casa', servers: [LINEAR, github] },
    });
    expect(result.current.state).toStrictEqual({ status: 'ready', servers: [LINEAR, github] });
  });

  test('[STMCPK-BUS-U02] an HTTP server takes its headers; a broken line or a bad URL is the error, and nothing is saved', async () => {
    const calls = mainAnswering({
      'connections:mcps': () => ok({ id: 'claude-casa', servers: [] }),
      'connections:configure': echo,
    });
    const { result } = renderHook(() => useMcps('claude-casa'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', servers: [] }),
    );
    const http: McpForm = { ...FORM, name: 'linear', transport: 'http', url: 'nada', headers: '' };
    expect(await act(() => result.current.add({ ...FORM, env: 'SEM-IGUAL' }))).toStrictEqual({
      code: 'invalid-mcp',
      message: 'Falta "=" em: SEM-IGUAL',
    });
    expect(await act(() => result.current.add(http))).toStrictEqual({
      code: 'invalid-mcp',
      message: 'url: Invalid URL',
    });
    expect(
      await act(() => result.current.add({ ...http, headers: 'Authorization' })),
    ).toStrictEqual({
      code: 'invalid-mcp',
      message: 'Falta ":" em: Authorization',
    });
    expect(calls.map((call) => call.channel)).toStrictEqual(['connections:mcps']);
    await act(() =>
      result.current.add({
        ...http,
        url: 'https://mcp.linear.app/mcp',
        headers: 'Authorization: Bearer lin:1',
      }),
    );
    expect(calls.at(-1)).toStrictEqual({
      channel: 'connections:configure',
      input: {
        id: 'claude-casa',
        servers: [
          {
            name: 'linear',
            transport: 'http',
            url: 'https://mcp.linear.app/mcp',
            headers: { Authorization: 'Bearer lin:1' },
          },
        ],
      },
    });
  });

  test('[STMCPK-BUS-U03] removing saves the others; checking asks the provider and keeps what it saw', async () => {
    const seen = [
      { server: 'linear', status: 'connected' as const, tools: [{ name: 'list_issues' }] },
    ];
    const calls = mainAnswering({
      'connections:mcps': () => ok({ id: 'claude-casa', servers: [LINEAR] }),
      'connections:configure': echo,
      'connections:tools': () => ok({ id: 'claude-casa', servers: seen }),
    });
    const { result } = renderHook(() => useMcps('claude-casa'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', servers: [LINEAR] }),
    );
    act(() => result.current.check());
    expect(result.current.inventory).toStrictEqual({ status: 'checking' });
    await waitFor(() =>
      expect(result.current.inventory).toStrictEqual({ status: 'ready', servers: seen }),
    );
    act(() => result.current.remove('linear'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'ready', servers: [] }),
    );
    expect(result.current.inventory).toStrictEqual({ status: 'idle' });
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'connections:mcps',
      'connections:tools',
      'connections:configure',
    ]);
  });

  test('[STMCPK-BUS-U04] servers that cannot be read, a check that fails or a save refused become the error', async () => {
    const refused = { code: 'denied', message: 'Sem chaveiro.' };
    mainAnswering({
      'connections:mcps': () => fail(refused),
      'connections:tools': () => fail(refused),
      'connections:configure': () => fail(refused),
    });
    const { result } = renderHook(() => useMcps('claude-casa'));
    await waitFor(() =>
      expect(result.current.state).toStrictEqual({ status: 'failed', message: 'Sem chaveiro.' }),
    );
    act(() => result.current.check());
    await waitFor(() =>
      expect(result.current.inventory).toStrictEqual({
        status: 'failed',
        message: 'Sem chaveiro.',
      }),
    );
    expect(await act(() => result.current.add(FORM))).toStrictEqual(refused);
  });
});
