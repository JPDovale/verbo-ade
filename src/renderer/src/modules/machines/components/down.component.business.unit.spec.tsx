import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { MachineSync } from '../../../../../shared/schemas/remote.schema';
import type { Machine } from '../hooks/use-fleet.hook';
import { DownComponent } from './down.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com as respostas por canal e cada chamada anotada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const farm: Machine = {
  id: 'fazenda',
  name: 'Fazenda',
  local: false,
  address: 'ana@fazenda',
  state: 'offline',
  error: 'ssh: connect to host fazenda port 22: timed out',
  server: null,
};

/** A máquina conectada, com a sincronização dada (na versão 0.1.0 do app). */
function held(state: MachineSync['state'], more: Partial<MachineSync> = {}): Machine {
  return {
    ...farm,
    state: 'connected',
    error: null,
    server: { id: 'srv-1', name: 'fazenda', version: '0.0.9', build: 'abc' },
    sync: { state, version: '0.1.0', received: null, total: null, reason: null, ...more },
  };
}

/** O aviso da máquina dada, com cada saída anotada. */
function shown(machine: Machine) {
  const done: string[] = [];
  const { container } = render(
    <DownComponent
      machine={machine}
      onChanged={() => done.push('changed')}
      onHome={() => done.push('home')}
      onManage={() => done.push('manage')}
    />,
  );
  return { view: within(container), container, done };
}

describe('DownComponent', () => {
  test('[DOWN-BUS-U01] one window in the place of the others: which machine, that there is no connection, the state in words, what to do and what ssh said', () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    const { view, container } = shown(farm);
    expect(container.querySelector('header')?.textContent).toBe('Fazenda');
    expect(view.getByText('No connection to Fazenda').className).toBe(
      'text-base font-medium text-text',
    );
    expect(view.getByText('No answer', { selector: 'span' }).className).toBe(
      'min-w-0 truncate text-sm text-muted',
    );
    expect(view.getByRole('img', { name: 'No answer' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current text-danger',
    );
    expect(
      view.getByText(
        'The machine did not answer. It is tried again on its own; check the network and the address.',
      ).className,
    ).toBe('text-xs text-muted');
    expect(view.getByText('ssh: connect to host fazenda port 22: timed out').className).toBe(
      'text-xs text-faint font-mono',
    );
    expect(view.getAllByRole('button').map((button) => button.textContent)).toStrictEqual([
      'Reconnect',
      'Back to this machine',
      'Open Settings → Machines',
    ]);
  });

  test('[DOWN-BUS-U02] the two ways out and the shortcut: reconnecting asks the main process for that machine and reads the machines again; going back and opening the machines tell who shows the app', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({ 'remotes:reconnect': ok({ machine: 'fazenda' }) });
    const { view, done } = shown(farm);
    fireEvent.click(view.getByText('Reconnect'));
    expect(view.getByText('Reconnect').hasAttribute('disabled')).toBe(true);
    await waitFor(() => expect(done).toStrictEqual(['changed']));
    expect(view.getByText('Reconnect').hasAttribute('disabled')).toBe(false);
    fireEvent.click(view.getByText('Back to this machine'));
    fireEvent.click(view.getByText('Open Settings → Machines'));
    expect(done).toStrictEqual(['changed', 'home', 'manage']);
    expect(calls).toStrictEqual([{ channel: 'remotes:reconnect', input: { machine: 'fazenda' } }]);
  });

  test('[DOWN-BUS-U03] each state says its own thing, in Portuguese too: trying to connect pulses, a key to check says so; a reconnection that fails shows why', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering({
      'remotes:reconnect': fail({ code: 'io-failed', message: 'Não deu para reconectar.' }),
    });
    const trying = shown({ ...farm, state: 'connecting', error: null });
    expect(trying.view.getByText('Sem conexão com Fazenda').tagName).toBe('P');
    expect(trying.view.getByText('Tentando conectar…').className).toBe('text-xs text-muted');
    expect(trying.view.getByRole('img', { name: 'Conectando' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current animate-pulse text-faint',
    );
    const untrusted = shown({ ...farm, state: 'untrusted', error: null });
    expect(
      untrusted.view.getByText(
        'A chave desta máquina não é conhecida por este app, ou mudou. Confira a chave para voltar a conectar.',
      ).className,
    ).toBe('text-xs text-muted');
    expect(untrusted.view.getAllByRole('button').map((button) => button.textContent)).toStrictEqual(
      ['Reconectar', 'Voltar para esta máquina', 'Abrir Configurações → Máquinas'],
    );
    fireEvent.click(untrusted.view.getByText('Reconectar'));
    expect((await untrusted.view.findByText('Não deu para reconectar.')).className).toBe(
      'text-xs text-danger',
    );
    document.documentElement.lang = 'en';
  });

  test('[DOWN-BUS-U04] with the machine connected, nothing shows', () => {
    mainAnswering({});
    const { container } = shown({ ...farm, state: 'connected', error: null });
    expect(container.innerHTML).toBe('');
  });

  test('[DOWN-BUS-U05] connected but held by the sync, the window says which machine, how the sync goes, and the two ways out: trying again aligns that machine, going back tells who shows the app', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({ 'remotes:align': ok({ machine: 'fazenda' }) });
    const { view, done } = shown(held('syncing'));
    expect(view.getByText('Fazenda is not on the version of this app').tagName).toBe('P');
    expect(view.getByText('Installing version 0.1.0…').className).toBe('text-xs text-muted');
    expect(view.getAllByRole('button').map((button) => button.textContent)).toStrictEqual([
      'Try again',
      'Back to this machine',
    ]);
    fireEvent.click(view.getByText('Try again'));
    expect(view.getByText('Try again').hasAttribute('disabled')).toBe(true);
    await waitFor(() => expect(done).toStrictEqual(['changed']));
    fireEvent.click(view.getByText('Back to this machine'));
    expect(done).toStrictEqual(['changed', 'home']);
    expect(calls).toStrictEqual([{ channel: 'remotes:align', input: { machine: 'fazenda' } }]);
  });

  test('[DOWN-BUS-U06] each held state says its own thing, a failure with its reason, in Portuguese too; a refused retry shows why', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering({ 'remotes:align': fail({ code: 'not-found', message: 'Essa máquina saiu.' }) });
    const failed = shown(held('failed', { reason: 'install-failed' }));
    expect(failed.view.getByText('Fazenda não está na versão deste app').tagName).toBe('P');
    expect(failed.view.getByText('O servidor de lá não ficou na versão 0.1.0.').className).toBe(
      'text-xs text-danger',
    );
    expect(
      failed.view.getByText('A instalação não terminou: o servidor de lá segue na versão dele.')
        .className,
    ).toBe('text-xs text-faint');
    fireEvent.click(failed.view.getByText('Tentar de novo'));
    expect((await failed.view.findByText('Essa máquina saiu.')).className).toBe(
      'text-xs text-danger',
    );
    const downloading = shown(held('downloading', { received: 300, total: 1200 }));
    expect(downloading.view.getByText('Baixando a versão 0.1.0: 25%').tagName).toBe('P');
    document.documentElement.lang = 'en';
  });

  test('[DOWN-BUS-U07] connected and only warned (manual, unavailable) or up to date, nothing shows', () => {
    mainAnswering({});
    expect(shown(held('manual')).container.innerHTML).toBe('');
    expect(shown(held('unavailable', { reason: 'app' })).container.innerHTML).toBe('');
    expect(shown(held('current')).container.innerHTML).toBe('');
  });

  test('[DOWN-BUS-U09] connected after a sync that failed while downloading the package, nothing shows: the server there stays whole on its version; busy or contested, the window holds it', () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    expect(shown(held('failed', { reason: 'download-failed' })).container.innerHTML).toBe('');
    expect(shown(held('failed', { reason: 'not-found' })).container.innerHTML).toBe('');
    expect(shown(held('failed', { reason: 'checksum-mismatch' })).container.innerHTML).toBe('');
    const busy = shown(held('failed', { reason: 'upgrade-busy' }));
    expect(busy.view.getByText('Fazenda is not on the version of this app').tagName).toBe('P');
    const contested = shown(held('failed', { reason: 'contested' }));
    expect(contested.view.getByText('Fazenda is not on the version of this app').tagName).toBe('P');
  });

  test('[DOWN-BUS-U08] connected and waiting for the restart (installed, the turns there still going), nothing shows: the machine stays in use, so a turn waiting for the person can be answered', () => {
    mainAnswering({});
    expect(shown(held('waiting')).container.innerHTML).toBe('');
  });
});
