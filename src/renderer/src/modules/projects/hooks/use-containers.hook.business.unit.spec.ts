import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { sandboxesEvents } from '../../../../../shared/contracts/sandboxes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { SandboxApp, SandboxContainer } from '../../../../../shared/schemas/sandbox.schema';
import { useContainers } from './use-containers.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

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
function mainWith(main: { containers: SandboxContainer[]; apps?: SandboxApp[] }): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      const answers: Record<string, unknown> = {
        'sandboxes:containers': ok({ containers: main.containers, apps: main.apps ?? [] }),
        'sandboxes:select': ok({ id: 'loja', services: ['db'], apps: null }),
        'sandboxes:halt': ok({ id: 'loja', halted: ['inference'] }),
      };
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

describe('useContainers', () => {
  test('[USECNT-BUS-U01] samples the services of the sandbox, again and again (a container falls without notice)', async () => {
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

  test('[USECNT-BUS-U04] another sandbox starts empty, and a late answer about the previous one is dropped', async () => {
    const late = { release: (): void => undefined };
    const previous = new Promise((resolve) => {
      late.release = () => resolve(ok({ containers: [service('db', true, true)], apps: [] }));
    });
    const answers = [
      previous,
      Promise.resolve(ok({ containers: [service('redis', true, false)], apps: [] })),
    ];
    window.verbo = bridgeOf(verboContracts, () => answers.shift() ?? previous, bus.subscribe);
    const { result, rerender, unmount } = renderHook(({ id }) => useContainers(id, 60_000), {
      initialProps: { id: 'a' },
    });
    rerender({ id: 'b' });
    await waitFor(() =>
      expect(result.current.containers).toStrictEqual([service('redis', true, false)]),
    );
    await act(async () => {
      late.release();
      await Promise.resolve();
    });
    expect(result.current.containers).toStrictEqual([service('redis', true, false)]);
    unmount();
  });

  test('[USECNT-BUS-U05] unchecking a part of the application saves the checked ones, and shows it at once', async () => {
    const web: SandboxApp = { env: 'WEB_PORT', name: 'Loja', chosen: true };
    const admin: SandboxApp = { env: 'ADMIN_PORT', name: 'Admin', chosen: true };
    const main = { containers: [], apps: [web, admin] };
    const calls = mainWith(main);
    const { result, unmount } = renderHook(() => useContainers('loja', 60_000));
    await waitFor(() => expect(result.current.apps.length).toBe(2));
    main.apps = [web, { ...admin, chosen: false }];
    await act(() => result.current.chooseApp('ADMIN_PORT', false));
    expect(calls.filter(({ channel }) => channel === 'sandboxes:select')).toStrictEqual([
      { channel: 'sandboxes:select', input: { id: 'loja', apps: ['WEB_PORT'] } },
    ]);
    expect(result.current.apps).toStrictEqual(main.apps);
    unmount();
  });

  test('[USECNT-BUS-U06] says when the services are known: not before the first answer, and also after one that fails', async () => {
    const pending = Promise.withResolvers<unknown>();
    window.verbo = bridgeOf(verboContracts, () => pending.promise, bus.subscribe);
    const { result, unmount } = renderHook(() => useContainers('loja', 60_000));
    expect(result.current.loaded).toBe(false);
    act(() => pending.resolve(fail({ code: 'docker-failed', message: 'sem docker' })));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.containers).toStrictEqual([]);
    unmount();
  });

  test('[USECNT-BUS-U07] reads again when the server says this sandbox changed, not another', async () => {
    const main = { containers: [service('db', true, false)] };
    const calls = mainWith(main);
    const { result } = renderHook(() => useContainers('loja', 60_000));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    main.containers = [service('db', true, true)];
    act(() => bus.emit(sandboxesEvents.changed.channel, { id: 'outro' }));
    act(() => bus.emit(sandboxesEvents.changed.channel, { id: 'loja' }));
    await waitFor(() =>
      expect(result.current.containers).toStrictEqual([service('db', true, true)]),
    );
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:containers', input: { id: 'loja' } },
      { channel: 'sandboxes:containers', input: { id: 'loja' } },
    ]);
  });
});
