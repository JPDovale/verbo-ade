import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { SandboxContainer } from '../../../../../shared/schemas/sandbox.schema';
import { useContainers } from './use-containers.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** Um serviço do compose (marcado, sem ser dependência). */
function service(name: string, chosen: boolean, running: boolean): SandboxContainer {
  return { name, chosen, needed: false, running };
}

/**
 * A ponte de verdade, com o servidor dizendo os serviços que estão em `main.containers` e
 * respondendo a escolha e a parada como pedidas.
 */
function mainWith(main: { containers: SandboxContainer[] }): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    const answers: Record<string, unknown> = {
      'sandboxes:containers': ok({ containers: main.containers }),
      'sandboxes:select': ok({ id: 'loja', services: ['db'] }),
      'sandboxes:halt': ok({ id: 'loja', halted: ['inference'] }),
    };
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

describe('useContainers', () => {
  test('[USECNT-BUS-U01] reads the services of the sandbox, again and again', async () => {
    const main = { containers: [service('db', true, true)] };
    const calls = mainWith(main);
    const { result, unmount } = renderHook(() => useContainers('loja', 5));
    await waitFor(() => expect(result.current.containers).toStrictEqual(main.containers));
    main.containers = [service('db', true, false)];
    await waitFor(() =>
      expect(result.current.containers).toStrictEqual([service('db', true, false)]),
    );
    unmount();
    expect(calls[0]).toStrictEqual({ channel: 'sandboxes:containers', input: { id: 'loja' } });
  });

  test('[USECNT-BUS-U02] unchecking saves the checked ones for the next start, and shows it at once', async () => {
    const main = { containers: [service('db', true, true), service('inference', true, true)] };
    const calls = mainWith(main);
    const { result, unmount } = renderHook(() => useContainers('loja', 60_000));
    await waitFor(() => expect(result.current.containers.length).toBe(2));
    main.containers = [service('db', true, true), service('inference', false, true)];
    await act(() => result.current.choose('inference', false));
    expect(calls.filter(({ channel }) => channel === 'sandboxes:select')).toStrictEqual([
      { channel: 'sandboxes:select', input: { id: 'loja', services: ['db'] } },
    ]);
    expect(result.current.containers).toStrictEqual(main.containers);
    unmount();
  });

  test('[USECNT-BUS-U03] stopping asks to stop only that service, then reads again', async () => {
    const main = { containers: [service('inference', true, true)] };
    const calls = mainWith(main);
    const { result, unmount } = renderHook(() => useContainers('loja', 60_000));
    await waitFor(() => expect(result.current.containers.length).toBe(1));
    main.containers = [service('inference', true, false)];
    await act(() => result.current.halt('inference'));
    expect(calls.map(({ channel }) => channel)).toStrictEqual([
      'sandboxes:containers',
      'sandboxes:halt',
      'sandboxes:containers',
    ]);
    expect(calls[1]?.input).toStrictEqual({ id: 'loja', services: ['inference'] });
    expect(result.current.containers).toStrictEqual(main.containers);
    unmount();
  });
});
