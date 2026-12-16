import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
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
});
