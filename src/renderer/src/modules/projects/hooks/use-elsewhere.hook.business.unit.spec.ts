import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Project } from '../../../../../shared/schemas/project.schema';
import { useElsewhere } from './use-elsewhere.hook';

afterEach(cleanup);

/** Os avisos que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

const shop: Project = { path: '/srv/loja', name: 'Loja', person: 'ana' };
const blog: Project = { path: '/srv/blog', name: 'Blog', person: null };

/** A ponte de verdade: os projetos de cada máquina pelo id dela (mudáveis), e cada chamada anotada. */
function mainAnswering(projects: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(
    verboContracts,
    (channel, input) => {
      calls.push({ channel, input });
      return Promise.resolve(projects[JSON.stringify(input)]);
    },
    bus.subscribe,
  );
  return calls;
}

describe('useElsewhere', () => {
  test('[USEELS-BUS-U01] reads the projects open on each machine given, without changing the focus; nothing before the first reading, and no call with no machine', async () => {
    const calls = mainAnswering({
      '{"machine":"fazenda"}': ok({ projects: [shop], invalid: [] }),
      '{"machine":"nuvem"}': ok({ projects: [], invalid: [] }),
    });
    const none = renderHook(() => useElsewhere([]));
    expect(none.result.current('fazenda')).toBe(undefined);
    const { result } = renderHook(() => useElsewhere(['fazenda', 'nuvem']));
    expect(result.current('fazenda')).toBe(undefined);
    await waitFor(() => expect(result.current('fazenda')).toStrictEqual([shop]));
    expect(result.current('nuvem')).toStrictEqual([]);
    expect(calls).toStrictEqual([
      { channel: 'remotes:projects', input: { machine: 'fazenda' } },
      { channel: 'remotes:projects', input: { machine: 'nuvem' } },
    ]);
  });

  test('[USEELS-BUS-U02] reads again on remotes:changed; a reading that fails (the machine went away) keeps the projects read before', async () => {
    const projects: Record<string, unknown> = {
      '{"machine":"fazenda"}': ok({ projects: [shop], invalid: [] }),
    };
    const calls = mainAnswering(projects);
    const { result } = renderHook(() => useElsewhere(['fazenda']));
    await waitFor(() => expect(result.current('fazenda')).toStrictEqual([shop]));
    projects['{"machine":"fazenda"}'] = ok({ projects: [shop, blog], invalid: [] });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await waitFor(() => expect(result.current('fazenda')).toStrictEqual([shop, blog]));
    projects['{"machine":"fazenda"}'] = fail({ code: 'offline', message: 'Sem conexão.' });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await waitFor(() => expect(calls).toHaveLength(3));
    await act(() => Promise.resolve());
    expect(result.current('fazenda')).toStrictEqual([shop, blog]);
  });

  test('[USEELS-BUS-U03] a machine that never answered shows no project', async () => {
    const calls = mainAnswering({
      '{"machine":"fazenda"}': fail({ code: 'offline', message: 'Sem conexão.' }),
    });
    const { result } = renderHook(() => useElsewhere(['fazenda']));
    await waitFor(() => expect(result.current('fazenda')).toStrictEqual([]));
    expect(calls).toHaveLength(1);
  });

  test('[USEELS-BUS-U04] the projects of a machine are read again when it comes to be among the connected ones, with no notice needed; the ones already connected on mounting are read once', async () => {
    const projects: Record<string, unknown> = {
      '{"machine":"fazenda"}': fail({ code: 'server-offline', message: 'Sem conexão.' }),
      '{"machine":"nuvem"}': ok({ projects: [blog], invalid: [] }),
    };
    const calls = mainAnswering(projects);
    const { result, rerender } = renderHook(
      ({ connected }: { readonly connected: readonly string[] }) =>
        useElsewhere(['fazenda', 'nuvem'], connected),
      { initialProps: { connected: ['nuvem'] } },
    );
    await waitFor(() => expect(result.current('nuvem')).toStrictEqual([blog]));
    expect(result.current('fazenda')).toStrictEqual([]);
    expect(calls).toHaveLength(2);
    projects['{"machine":"fazenda"}'] = ok({ projects: [shop], invalid: [] });
    rerender({ connected: ['nuvem'] });
    await act(() => Promise.resolve());
    expect(calls).toHaveLength(2);
    rerender({ connected: ['nuvem', 'fazenda'] });
    await waitFor(() => expect(result.current('fazenda')).toStrictEqual([shop]));
    expect(calls.slice(2)).toStrictEqual([
      { channel: 'remotes:projects', input: { machine: 'fazenda' } },
    ]);
  });
});
