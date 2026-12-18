import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { commandsEvents } from '../../../../../shared/contracts/commands.contract';
import { remotesEvents } from '../../../../../shared/contracts/remotes.contract';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { Bus } from '../../../../../shared/kernel/bus';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { BackgroundCommand } from '../../../../../shared/schemas/command.schema';
import type { MachineView } from '../../../../../shared/schemas/remote.schema';
import { useBackground } from './use-background.hook';

afterEach(cleanup);

/** Os avisos do servidor que a ponte reparte. */
const bus = new Bus();

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal (mudável) e anotando cada chamada. */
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

/** As leituras de um canal. */
function readsOf(calls: readonly Call[], channel: string): Call[] {
  return calls.filter((call) => call.channel === channel);
}

const server = { id: 'srv-1', name: 'notebook', version: '0.0.9', build: 'abc' };

/** A máquina local, em foco, e uma remota fora dele. */
const local: MachineView = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server,
  usage: null,
  focused: true,
};
const farm: MachineView = {
  ...local,
  id: 'fazenda',
  name: 'Fazenda',
  local: false,
  address: 'ana@fazenda',
  focused: false,
};

/** Um dev server que o agente do chat deixou rodando, e um build que terminou antes. */
const dev: BackgroundCommand = {
  id: 'bg-1a2b',
  chat: 'loja',
  command: 'pnpm dev',
  cwd: '/home/ana/loja',
  startedAt: '2026-12-17T10:00:00.000Z',
  status: 'running',
  code: null,
};
const build: BackgroundCommand = {
  ...dev,
  id: 'bg-0f0f',
  command: 'pnpm build --watch',
  status: 'exited',
  code: 0,
  endedAt: '2026-12-17T09:59:00.000Z',
};

describe('useBackground', () => {
  test('[USEBAC-BUS-U01] reads the background commands of the chat and the name of the machine in focus, nothing before they come', async () => {
    const calls = mainAnswering({
      'commands:background': ok({ commands: [dev, build] }),
      'remotes:overview': ok({ machines: [farm, local] }),
    });
    const { result } = renderHook(() => useBackground('loja'));
    expect(result.current.commands).toBe(undefined);
    expect(result.current.machine).toBe(undefined);
    await waitFor(() => expect(result.current.commands).toStrictEqual([dev, build]));
    await waitFor(() => expect(result.current.machine).toBe('notebook'));
    expect(readsOf(calls, 'commands:background')).toStrictEqual([
      { channel: 'commands:background', input: { chat: 'loja' } },
    ]);
    expect(readsOf(calls, 'remotes:overview')).toStrictEqual([
      { channel: 'remotes:overview', input: {} },
    ]);
  });

  test('[USEBAC-BUS-U02] is read again only when the server says a command of this chat changed, not of another one; a list that cannot be read is undefined', async () => {
    const answers: Record<string, unknown> = {
      'commands:background': ok({ commands: [dev] }),
      'remotes:overview': ok({ machines: [local] }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useBackground('loja'));
    await waitFor(() => expect(result.current.commands).toStrictEqual([dev]));
    answers['commands:background'] = ok({ commands: [{ ...dev, status: 'exited', code: 1 }] });
    act(() => bus.emit(commandsEvents.background.channel, { chat: 'blog' }));
    await act(() => Promise.resolve());
    expect(result.current.commands).toStrictEqual([dev]);
    expect(readsOf(calls, 'commands:background').length).toBe(1);
    act(() => bus.emit(commandsEvents.background.channel, { chat: 'loja' }));
    await waitFor(() =>
      expect(result.current.commands).toStrictEqual([{ ...dev, status: 'exited', code: 1 }]),
    );
    answers['commands:background'] = fail({ code: 'io-failed', message: 'sem lista' });
    act(() => bus.emit(commandsEvents.background.channel, { chat: 'loja' }));
    await waitFor(() => expect(result.current.commands).toBe(undefined));
    expect(readsOf(calls, 'commands:background').length).toBe(3);
  });

  test('[USEBAC-BUS-U03] halting a command asks the server to stop it by its id', async () => {
    const calls = mainAnswering({
      'commands:background': ok({ commands: [dev] }),
      'remotes:overview': ok({ machines: [local] }),
      'commands:halt': ok({ ...dev, status: 'stopped', stoppedBy: 'person' }),
    });
    const { result } = renderHook(() => useBackground('loja'));
    await waitFor(() => expect(result.current.commands).toStrictEqual([dev]));
    await act(() => result.current.halt('bg-1a2b'));
    expect(readsOf(calls, 'commands:halt')).toStrictEqual([
      { channel: 'commands:halt', input: { id: 'bg-1a2b' } },
    ]);
  });

  test('[USEBAC-BUS-U04] with no one telling the machines (as in the web mode) there is no machine name, and it comes when the machines change', async () => {
    const answers: Record<string, unknown> = {
      'commands:background': ok({ commands: [] }),
      'remotes:overview': fail({ code: 'not-found', message: 'Sem máquinas.' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useBackground('loja'));
    await waitFor(() => expect(result.current.commands).toStrictEqual([]));
    await waitFor(() => expect(readsOf(calls, 'remotes:overview').length).toBe(1));
    expect(result.current.machine).toBe(undefined);
    answers['remotes:overview'] = ok({
      machines: [
        { ...local, focused: false },
        { ...farm, focused: true },
      ],
    });
    act(() => bus.emit(remotesEvents.changed.channel, {}));
    await waitFor(() => expect(result.current.machine).toBe('Fazenda'));
    expect(readsOf(calls, 'remotes:overview').length).toBe(2);
  });
});
