import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { KnownServer } from '../hooks/use-servers.hook';
import { RemoteComponent } from './remote.component';

/** A linha do servidor, com usar e remover anotados. */
function rowOf(server: KnownServer, active: boolean) {
  document.documentElement.lang = 'en';
  const actions: string[] = [];
  const { container } = render(
    <RemoteComponent
      active={active}
      onRemove={(id) => actions.push(`remove:${id}`)}
      onUse={(id) => actions.push(`use:${id}`)}
      server={server}
    />,
  );
  return { view: within(container), container, actions };
}

const local: KnownServer = {
  id: 'local',
  name: 'Esta máquina',
  address: null,
  state: 'connected',
  info: { id: 'srv-1', name: 'casa', version: '0.1.0', build: 'abc' },
  error: null,
};
const vm: KnownServer = {
  id: 'vm',
  name: 'VM',
  address: 'ws://10.0.0.2:7420',
  state: null,
  info: null,
  error: null,
};

describe('RemoteComponent', () => {
  test('[REMO1-BUS-U01] the active local server: this machine, connected, the server name and version, in use and never removable', () => {
    const { view, container } = rowOf(local, true);
    expect(container.firstElementChild?.textContent).toBe(
      'This machineConnectedConnectedcasa · Version 0.1.0In use',
    );
    expect(view.getByRole('img', { name: 'Connected' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current text-positive',
    );
    expect(view.queryByRole('button')).toBe(null);
  });

  test('[REMO1-BUS-U02] a remote that is not in use: its name and address, no state, and buttons to use and remove it', () => {
    const { view, container, actions } = rowOf(vm, false);
    expect(container.firstElementChild?.textContent).toBe('VMws://10.0.0.2:7420Use');
    expect(view.queryByRole('img')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Use' }));
    fireEvent.click(view.getByRole('button', { name: 'Remove' }));
    expect(actions).toStrictEqual(['use:vm', 'remove:vm']);
  });

  test('[REMO1-BUS-U03] an active remote that refused: the state in red and the error below the address', () => {
    const { view } = rowOf({ ...vm, state: 'refused', error: 'Token revogado.' }, true);
    expect(view.getByRole('img', { name: 'Refused' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current text-danger',
    );
    expect(view.getByText('Token revogado.').className).toBe('text-xs text-danger');
    expect(view.getByText('In use').tagName).toBe('SPAN');
  });
});
