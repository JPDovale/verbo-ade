import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { RemoteProbe } from '../../../../../shared/schemas/remote.schema';
import { useLink } from './use-link.hook';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com as respostas por canal (mudáveis) e cada chamada anotada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const server = { id: 'srv-2', name: 'fazenda', version: '0.0.6', build: 'abc' };
const ready: RemoteProbe = { outcome: 'ready', detail: '', keys: [], changed: false, server };
const FINGERPRINT = `SHA256:${'A'.repeat(43)}`;
const untrusted: RemoteProbe = {
  outcome: 'untrusted',
  detail: 'Host key verification failed.',
  keys: [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }],
  changed: false,
  server: null,
};

/** O fluxo aberto, com o endereço da fazenda digitado. */
function typed(onAdded: () => void = () => {}) {
  const hook = renderHook(() => useLink(onAdded));
  act(() => hook.result.current.start());
  act(() => hook.result.current.edit('name', 'Fazenda'));
  act(() => hook.result.current.edit('host', 'fazenda.local'));
  return hook;
}

describe('useLink', () => {
  test('[USEL1-BUS-U01] starts closed; opened, it is on the address with an empty draft, where the name and the host are still missing', () => {
    mainAnswering({});
    const { result } = renderHook(() => useLink(() => {}));
    expect(result.current.flow).toStrictEqual({ step: 'closed' });
    act(() => result.current.start());
    expect(result.current.flow).toStrictEqual({ step: 'address' });
    expect(result.current.draft).toStrictEqual({ name: '', host: '', user: '', port: '' });
    expect(result.current.invalid).toStrictEqual(['name', 'host']);
  });

  test('[USEL1-BUS-U02] each field is checked as it is typed by the schemas of the contract: a host that starts with a hyphen, a user with a space and a port out of range do not pass', () => {
    mainAnswering({});
    const { result } = typed();
    expect(result.current.invalid).toStrictEqual([]);
    expect(result.current.address).toBe('fazenda.local');
    act(() => result.current.edit('host', '-oProxyCommand=sh'));
    act(() => result.current.edit('user', 'ana maria'));
    act(() => result.current.edit('port', '70000'));
    expect(result.current.invalid).toStrictEqual(['host', 'user', 'port']);
    act(() => result.current.edit('port', '22a'));
    expect(result.current.invalid).toStrictEqual(['host', 'user', 'port']);
    act(() => result.current.edit('host', 'fazenda.local'));
    act(() => result.current.edit('user', 'ana'));
    act(() => result.current.edit('port', '2222'));
    expect(result.current.invalid).toStrictEqual([]);
    expect(result.current.address).toBe('-p 2222 ana@fazenda.local');
    act(() => result.current.edit('name', 'x'.repeat(41)));
    expect(result.current.invalid).toStrictEqual(['name']);
  });

  test('[USEL1-BUS-U03] testing probes the address over ssh, with the empty user and port as null, and shows what it found; adding saves the machine, closes and tells who lists', async () => {
    const calls = mainAnswering({
      'remotes:probe': ok(ready),
      'remotes:add': ok({
        id: 'fazenda',
        name: 'Fazenda',
        host: 'fazenda.local',
        user: null,
        port: null,
      }),
    });
    const added: string[] = [];
    const { result } = typed(() => added.push('added'));
    act(() => result.current.test());
    expect(result.current.flow).toStrictEqual({ step: 'testing' });
    await waitFor(() =>
      expect(result.current.flow).toStrictEqual({ step: 'tested', probe: ready, busy: false }),
    );
    act(() => result.current.add());
    expect(result.current.flow).toStrictEqual({ step: 'tested', probe: ready, busy: true });
    await waitFor(() => expect(result.current.flow).toStrictEqual({ step: 'closed' }));
    expect(added).toStrictEqual(['added']);
    expect(calls).toStrictEqual([
      { channel: 'remotes:probe', input: { host: 'fazenda.local', user: null, port: null } },
      {
        channel: 'remotes:add',
        input: { name: 'Fazenda', host: 'fazenda.local', user: null, port: null },
      },
    ]);
  });

  test('[USEL1-BUS-U04] trusting sends the fingerprints shown and tests again; a machine that showed another key just then saves nothing and says so', async () => {
    const answers: Record<string, unknown> = {
      'remotes:probe': ok(untrusted),
      'remotes:trust': ok({ trusted: false }),
    };
    const calls = mainAnswering(answers);
    const { result } = typed();
    act(() => result.current.edit('user', 'ana'));
    act(() => result.current.edit('port', '2222'));
    act(() => result.current.test());
    await waitFor(() => expect(result.current.flow.step).toBe('tested'));
    act(() => result.current.trust());
    await waitFor(() => expect(result.current.refused).toBe(true));
    expect(result.current.flow).toStrictEqual({ step: 'tested', probe: untrusted, busy: false });
    answers['remotes:trust'] = ok({ trusted: true });
    answers['remotes:probe'] = ok(ready);
    act(() => result.current.trust());
    await waitFor(() =>
      expect(result.current.flow).toStrictEqual({ step: 'tested', probe: ready, busy: false }),
    );
    expect(result.current.refused).toBe(false);
    const address = { host: 'fazenda.local', user: 'ana', port: 2222 };
    expect(calls).toStrictEqual([
      { channel: 'remotes:probe', input: address },
      { channel: 'remotes:trust', input: { ...address, fingerprints: [FINGERPRINT] } },
      { channel: 'remotes:trust', input: { ...address, fingerprints: [FINGERPRINT] } },
      { channel: 'remotes:probe', input: address },
    ]);
  });

  test('[USEL1-BUS-U05] a test that cannot even run goes back to the address with the reason; an add that fails stays on the result with it', async () => {
    const answers: Record<string, unknown> = {
      'remotes:probe': fail({ code: 'io-failed', message: 'O ssh não está instalado.' }),
      'remotes:add': fail({ code: 'conflict', message: 'Já existe uma máquina com esse nome.' }),
    };
    mainAnswering(answers);
    const { result } = typed();
    act(() => result.current.test());
    await waitFor(() => expect(result.current.error).toBe('O ssh não está instalado.'));
    expect(result.current.flow).toStrictEqual({ step: 'address' });
    answers['remotes:probe'] = ok(ready);
    act(() => result.current.test());
    expect(result.current.error).toBe(undefined);
    await waitFor(() => expect(result.current.flow.step).toBe('tested'));
    act(() => result.current.add());
    await waitFor(() => expect(result.current.error).toBe('Já existe uma máquina com esse nome.'));
    expect(result.current.flow).toStrictEqual({ step: 'tested', probe: ready, busy: false });
  });

  test('[USEL1-BUS-U06] going back keeps what was typed; closing in the middle of a test drops the answer that still comes; opening again starts empty', async () => {
    const calls = mainAnswering({ 'remotes:probe': ok(ready) });
    const { result } = typed();
    act(() => result.current.test());
    act(() => result.current.close());
    await act(() => Promise.resolve());
    expect(result.current.flow).toStrictEqual({ step: 'closed' });
    act(() => result.current.back());
    expect(result.current.flow).toStrictEqual({ step: 'address' });
    expect(result.current.draft.host).toBe('fazenda.local');
    act(() => result.current.trust());
    act(() => result.current.add());
    expect(calls.map((call) => call.channel)).toStrictEqual(['remotes:probe']);
    act(() => result.current.start());
    expect(result.current.draft).toStrictEqual({ name: '', host: '', user: '', port: '' });
  });

  test('[USEL1-BUS-U07] trusting sends only the fingerprint shown, the first one, even when the test came with more than one key', async () => {
    const OTHER = `SHA256:${'B'.repeat(43)}`;
    const two: RemoteProbe = {
      ...untrusted,
      keys: [
        { type: 'ssh-ed25519', fingerprint: FINGERPRINT },
        { type: 'ssh-rsa', fingerprint: OTHER },
      ],
    };
    const calls = mainAnswering({
      'remotes:probe': ok(two),
      'remotes:trust': ok({ trusted: false }),
    });
    const { result } = typed();
    act(() => result.current.test());
    await waitFor(() => expect(result.current.flow.step).toBe('tested'));
    act(() => result.current.trust());
    await waitFor(() => expect(result.current.refused).toBe(true));
    expect(calls.at(-1)).toStrictEqual({
      channel: 'remotes:trust',
      input: { host: 'fazenda.local', user: null, port: null, fingerprints: [FINGERPRINT] },
    });
  });

  test('[USEL1-BUS-U08] checking the key of a machine already linked reads its address from the list, tests it, and after trusting asks to reconnect it, closes and tells who lists; it never adds', async () => {
    const calls = mainAnswering({
      'remotes:list': ok({
        remotes: [
          { id: 'fazenda', name: 'Fazenda', host: 'fazenda.local', user: 'ana', port: 2222 },
        ],
      }),
      'remotes:probe': ok(untrusted),
      'remotes:trust': ok({ trusted: true }),
      'remotes:reconnect': ok({ machine: 'fazenda' }),
    });
    const done: string[] = [];
    const { result } = renderHook(() => useLink(() => done.push('done')));
    act(() => result.current.check({ id: 'fazenda', name: 'Fazenda' }));
    expect(result.current.flow).toStrictEqual({ step: 'testing' });
    expect(result.current.checking).toStrictEqual({ id: 'fazenda', name: 'Fazenda' });
    await waitFor(() =>
      expect(result.current.flow).toStrictEqual({ step: 'tested', probe: untrusted, busy: false }),
    );
    expect(result.current.address).toBe('-p 2222 ana@fazenda.local');
    act(() => result.current.add());
    act(() => result.current.trust());
    await waitFor(() => expect(result.current.flow).toStrictEqual({ step: 'closed' }));
    expect(result.current.checking).toBe(undefined);
    expect(done).toStrictEqual(['done']);
    const address = { host: 'fazenda.local', user: 'ana', port: 2222 };
    expect(calls).toStrictEqual([
      { channel: 'remotes:list', input: {} },
      { channel: 'remotes:probe', input: address },
      { channel: 'remotes:trust', input: { ...address, fingerprints: [FINGERPRINT] } },
      { channel: 'remotes:reconnect', input: { machine: 'fazenda' } },
    ]);
  });

  test('[USEL1-BUS-U09] checking a machine whose key is already known only asks to reconnect it; one that left the list, or a list that does not read, stops with the reason', async () => {
    const answers: Record<string, unknown> = {
      'remotes:list': ok({
        remotes: [
          { id: 'fazenda', name: 'Fazenda', host: 'fazenda.local', user: null, port: null },
        ],
      }),
      'remotes:probe': ok(ready),
      'remotes:reconnect': fail({ code: 'io-failed', message: 'Não deu para reconectar.' }),
    };
    const calls = mainAnswering(answers);
    const { result } = renderHook(() => useLink(() => {}));
    act(() => result.current.check({ id: 'fazenda', name: 'Fazenda' }));
    await waitFor(() => expect(result.current.flow.step).toBe('tested'));
    act(() => result.current.reconnect());
    await waitFor(() => expect(result.current.error).toBe('Não deu para reconectar.'));
    expect(result.current.flow).toStrictEqual({ step: 'tested', probe: ready, busy: false });
    answers['remotes:reconnect'] = ok({ machine: 'fazenda' });
    act(() => result.current.reconnect());
    await waitFor(() => expect(result.current.flow).toStrictEqual({ step: 'closed' }));
    act(() => result.current.check({ id: 'nuvem', name: 'Nuvem' }));
    await waitFor(() => expect(result.current.flow).toStrictEqual({ step: 'failed', gone: true }));
    expect(result.current.error).toBe(undefined);
    answers['remotes:list'] = fail({ code: 'io-failed', message: 'A lista não se leu.' });
    act(() => result.current.check({ id: 'fazenda', name: 'Fazenda' }));
    await waitFor(() => expect(result.current.flow).toStrictEqual({ step: 'failed', gone: false }));
    expect(result.current.error).toBe('A lista não se leu.');
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'remotes:list',
      'remotes:probe',
      'remotes:reconnect',
      'remotes:reconnect',
      'remotes:list',
      'remotes:list',
    ]);
  });

  test('[USEL1-BUS-U10] a trust that fails keeps the code of the error beside what the main process said, and the next try clears both', async () => {
    const answers: Record<string, unknown> = {
      'remotes:probe': ok(untrusted),
      'remotes:trust': fail({ code: 'host-key-changed', message: 'A chave lida agora é outra.' }),
    };
    mainAnswering(answers);
    const { result } = typed();
    act(() => result.current.test());
    await waitFor(() => expect(result.current.flow.step).toBe('tested'));
    expect(result.current.trustFailure).toBe(undefined);
    act(() => result.current.trust());
    await waitFor(() => expect(result.current.trustFailure).toBe('host-key-changed'));
    expect(result.current.error).toBe('A chave lida agora é outra.');
    expect(result.current.refused).toBe(false);
    answers['remotes:trust'] = ok({ trusted: false });
    act(() => result.current.trust());
    expect(result.current.trustFailure).toBe(undefined);
    expect(result.current.error).toBe(undefined);
    await waitFor(() => expect(result.current.refused).toBe(true));
  });
});
