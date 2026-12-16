import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Machine } from '../hooks/use-fleet.hook';
import type { Link } from '../hooks/use-link.hook';
import { ListComponent, type ListProps } from './list.component';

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

const server = { id: 'srv-1', name: 'notebook', version: '0.0.6', build: 'abc' };

const local: Machine = {
  id: 'local',
  name: 'notebook',
  local: true,
  address: null,
  state: 'connected',
  error: null,
  server,
};

const farm: Machine = {
  id: 'fazenda',
  name: 'Fazenda',
  local: false,
  address: 'ana@fazenda',
  state: 'offline',
  error: 'ssh: connect to host fazenda port 22: timed out',
  server: null,
};

/** As máquinas dadas à página, com as releituras anotadas. */
function machinesOf(list: readonly Machine[], status: ListProps['machines']['status'] = 'ready') {
  const reloads: string[] = [];
  const machines: ListProps['machines'] = {
    status,
    list,
    several: list.some((machine) => !machine.local),
    reload: () => reloads.push('reload'),
  };
  return { machines, reloads };
}

/** O fluxo de ligar, fechado, com o começo anotado. */
function linkOf() {
  const done: string[] = [];
  const link: Link = {
    flow: { step: 'closed' },
    draft: { name: '', host: '', user: '', port: '' },
    invalid: ['name', 'host'],
    address: '',
    error: undefined,
    refused: false,
    start: () => done.push('start'),
    close: () => {},
    edit: () => {},
    back: () => {},
    test: () => {},
    trust: () => {},
    add: () => {},
  };
  return { link, done };
}

describe('ListComponent', () => {
  test('[LIST7-BUS-U01] with only this machine: the sentence of what the page is, this machine, that no remote one is linked yet, and the button that starts linking one', () => {
    document.documentElement.lang = 'en';
    mainAnswering({});
    const { link, done } = linkOf();
    const { container } = render(
      <ListComponent link={link} machines={machinesOf([local]).machines} />,
    );
    const view = within(container);
    expect(view.getByText(/^The machines linked to this app/).className).toBe('text-xs text-muted');
    expect(view.getByText('This machine').tagName).toBe('SPAN');
    expect(view.getByText('No remote machine linked yet.').className).toBe('text-xs text-faint');
    fireEvent.click(view.getByText('Add a machine'));
    expect(done).toStrictEqual(['start']);
  });

  test('[LIST7-BUS-U02] this machine first, then each remote one with its state; reconnecting one asks the main process and reads the machines again', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({ 'remotes:reconnect': ok({ machine: 'fazenda' }) });
    const { machines, reloads } = machinesOf([local, farm]);
    const { container } = render(<ListComponent link={linkOf().link} machines={machines} />);
    const view = within(container);
    expect(
      Array.from(container.querySelectorAll('svg[role="img"]'), (dot) =>
        dot.getAttribute('aria-label'),
      ),
    ).toStrictEqual(['Connected', 'No answer']);
    expect(view.queryByText('No remote machine linked yet.')).toBe(null);
    expect(view.getByText('ssh: connect to host fazenda port 22: timed out').tagName).toBe('P');
    fireEvent.click(view.getByRole('button', { name: 'Reconnect' }));
    await waitFor(() => expect(reloads).toStrictEqual(['reload']));
    expect(calls).toStrictEqual([{ channel: 'remotes:reconnect', input: { machine: 'fazenda' } }]);
  });

  test('[LIST7-BUS-U03] removing a machine, once confirmed, asks the server of this machine; a refusal shows its message in the card', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'remotes:remove': fail({ code: 'io-failed', message: 'Não deu para gravar a lista.' }),
    });
    const { container } = render(
      <ListComponent link={linkOf().link} machines={machinesOf([local, farm]).machines} />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Remove Fazenda' }));
    fireEvent.click(view.getByText('Remove'));
    expect((await view.findByText('Não deu para gravar a lista.')).className).toBe(
      'text-xs text-danger',
    );
    expect(calls).toStrictEqual([{ channel: 'remotes:remove', input: { id: 'fazenda' } }]);
  });

  test('[LIST7-BUS-U04] with nobody to tell the machines (the web mode), only the sentence that linking is done from the desktop app, with no button', () => {
    document.documentElement.lang = 'pt';
    mainAnswering({});
    const { container } = render(
      <ListComponent link={linkOf().link} machines={machinesOf([], 'unavailable').machines} />,
    );
    const view = within(container);
    expect(view.getByText('Só dá para ligar máquinas pelo app instalado.').className).toBe(
      'text-xs text-faint',
    );
    expect(view.queryByText('Adicionar máquina')).toBe(null);
    expect(view.queryByText('Nenhuma máquina remota ligada ainda.')).toBe(null);
    document.documentElement.lang = 'en';
  });
});
