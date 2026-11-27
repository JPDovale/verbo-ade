import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { MachinesComponent } from './machines.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal e o servidor respondendo por canal. */
function answering(answers: Record<string, unknown>): Call[] {
  document.documentElement.lang = 'en';
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const local = {
  id: 'local',
  name: 'Esta máquina',
  address: null,
  state: 'connected',
  info: { id: 'srv-1', name: 'casa', version: '0.1.0', build: 'abc' },
  error: null,
} as const;
const vm = {
  id: 'vm',
  name: 'VM',
  address: 'ws://10.0.0.2:7420',
  state: null,
  info: null,
  error: null,
} as const;
const status = {
  server: local.info,
  protocol: 1,
  busy: false,
  network: { enabled: false, host: '127.0.0.1', port: 7420, tls: false },
};
const connected = {
  'servers:list': ok({ active: 'local', servers: [local, vm] }),
  'host:status': ok(status),
  'devices:list': ok({ devices: [] }),
};

describe('MachinesComponent', () => {
  test('[MACHIN-BUS-U01] the known servers and, with the active one connected, the server in use and the paired machines', async () => {
    answering(connected);
    const { container } = render(<MachinesComponent />);
    const view = within(container);
    expect((await view.findByText('Server in use')).tagName).toBe('P');
    expect(view.getByText('This machine').tagName).toBe('SPAN');
    expect(view.getByText('ws://10.0.0.2:7420').tagName).toBe('SPAN');
    expect(view.getByText('Pair a machine', { selector: 'p' }).tagName).toBe('P');
    expect((await view.findByText('Paired machines')).tagName).toBe('P');
  });

  test('[MACHIN-BUS-U02] using another server switches to it and reloads the interface; a refusal shows its message', async () => {
    const answers: Record<string, unknown> = {
      ...connected,
      'servers:select': fail({ code: 'server-unknown', message: 'Servidor desconhecido.' }),
    };
    const calls = answering(answers);
    const reloads: string[] = [];
    const { container } = render(
      <MachinesComponent options={{ reload: () => reloads.push('reload') }} />,
    );
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Use' }));
    expect((await view.findByText('Servidor desconhecido.')).className).toBe('text-xs text-danger');
    expect(reloads).toStrictEqual([]);
    answers['servers:select'] = ok({ active: 'vm', servers: [local, vm] });
    fireEvent.click(view.getByRole('button', { name: 'Use' }));
    await waitFor(() => expect(reloads).toStrictEqual(['reload']));
    expect(calls.filter((call) => call.channel === 'servers:select')).toStrictEqual([
      { channel: 'servers:select', input: { id: 'vm' } },
      { channel: 'servers:select', input: { id: 'vm' } },
    ]);
  });

  test('[MACHIN-BUS-U03] adding a remote opens the form inline, and removing one drops it from the list', async () => {
    answering({
      ...connected,
      'servers:add': ok({ active: 'local', servers: [local, vm] }),
      'servers:remove': ok({ active: 'local', servers: [local] }),
    });
    const { container } = render(<MachinesComponent />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Add a remote server' }));
    expect(view.getByText('Add a remote server').tagName).toBe('P');
    expect(view.queryByRole('button', { name: 'Add a remote server' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(view.getByRole('button', { name: 'Add a remote server' }).tagName).toBe('BUTTON');
    fireEvent.click(view.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(view.queryByText('VM')).toBe(null));
  });

  test('[MACHIN-BUS-U04] with the active server offline, only the list shows, with its error; a failed list shows its message', async () => {
    answering({
      'servers:list': ok({
        active: 'local',
        servers: [{ ...local, state: 'offline', info: null, error: 'Sem resposta.' }],
      }),
    });
    const offline = render(<MachinesComponent />);
    const view = within(offline.container);
    expect((await view.findByText('Sem resposta.')).tagName).toBe('P');
    expect(view.queryByText('Server in use')).toBe(null);
    offline.unmount();
    answering({ 'servers:list': fail({ code: 'invalid-servers', message: 'servers.json: x' }) });
    const broken = within(render(<MachinesComponent />).container);
    expect((await broken.findByText('servers.json: x')).className).toBe('text-xs text-danger');
  });
});
