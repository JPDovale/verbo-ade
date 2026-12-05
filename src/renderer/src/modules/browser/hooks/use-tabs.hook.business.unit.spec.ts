import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { browserEvents } from '../../../../../shared/contracts/browser.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { BrowserState } from '../../../../../shared/schemas/browser.schema';
import { useTabs } from './use-tabs.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(answers[channel]);
    },
    bus.subscribe,
  );
  return calls;
}

const EMPTY: BrowserState = { tabs: [], active: null, driven: 0 };
const OPEN: BrowserState = {
  tabs: [
    {
      id: 'b1',
      url: 'http://localhost:5173/',
      title: 'Loja',
      loading: false,
      back: false,
      forward: false,
      owner: null,
    },
  ],
  active: 'b1',
  driven: 0,
};

describe('useTabs', () => {
  test('[USETAB-BUS-U01] starts loading, then shows the tabs; one that does not come is the failed state', async () => {
    mainAnswering({ 'browser:state': ok(OPEN) });
    const ready = renderHook(() => useTabs());
    expect(ready.result.current.view).toStrictEqual({ status: 'loading' });
    await waitFor(() =>
      expect(ready.result.current.view).toStrictEqual({ status: 'ready', state: OPEN }),
    );
    ready.unmount();
    const broken = { code: 'no-window', message: 'Sem janela.' };
    mainAnswering({ 'browser:state': fail(broken) });
    const failed = renderHook(() => useTabs());
    await waitFor(() =>
      expect(failed.result.current.view).toStrictEqual({ status: 'failed', error: broken }),
    );
    failed.unmount();
  });

  test('[USETAB-BUS-U02] reads the tabs again when the browser says it changed, keeping the same state while nothing changes', async () => {
    const answers: Record<string, unknown> = { 'browser:state': ok(EMPTY) };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useTabs());
    await waitFor(() =>
      expect(result.current.view).toStrictEqual({ status: 'ready', state: EMPTY }),
    );
    const first = result.current.view;
    act(() => bus.emit(browserEvents.changed.channel, {}));
    await waitFor(() => expect(calls.length).toBe(2));
    expect(result.current.view).toBe(first);
    answers['browser:state'] = ok(OPEN);
    act(() => bus.emit(browserEvents.changed.channel, {}));
    await waitFor(() =>
      expect(result.current.view).toStrictEqual({ status: 'ready', state: OPEN }),
    );
  });

  test('[USETAB-BUS-U03] what the person does goes to the browser, and the state that comes back is shown', async () => {
    const calls = mainAnswering({
      'browser:state': ok(EMPTY),
      'browser:open': ok(OPEN),
      'browser:select': ok(OPEN),
      'browser:close': ok(EMPTY),
      'browser:go': ok(OPEN),
      'browser:place': ok(OPEN),
    });
    const { result, unmount } = renderHook(() => useTabs());
    await waitFor(() =>
      expect(result.current.view).toStrictEqual({ status: 'ready', state: EMPTY }),
    );
    act(() => result.current.open('localhost:5173'));
    await waitFor(() =>
      expect(result.current.view).toStrictEqual({ status: 'ready', state: OPEN }),
    );
    act(() => result.current.open());
    act(() => result.current.select('b1'));
    act(() => result.current.go('b1', 'reload'));
    act(() => result.current.place({ x: 1, y: 2, width: 3, height: 4 }));
    act(() => result.current.close('b1'));
    await waitFor(() => expect(calls.length).toBe(7));
    expect(calls.slice(1)).toStrictEqual([
      { channel: 'browser:open', input: { url: 'localhost:5173' } },
      { channel: 'browser:open', input: {} },
      { channel: 'browser:select', input: { tab: 'b1' } },
      { channel: 'browser:go', input: { tab: 'b1', to: 'reload' } },
      { channel: 'browser:place', input: { bounds: { x: 1, y: 2, width: 3, height: 4 } } },
      { channel: 'browser:close', input: { tab: 'b1' } },
    ]);
    unmount();
  });
});
