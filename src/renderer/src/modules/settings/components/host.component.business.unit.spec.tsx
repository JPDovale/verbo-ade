import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { HostComponent } from './host.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function serverAnswering(answers: Record<string, unknown>): Call[] {
  document.documentElement.lang = 'en';
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const closed = {
  server: { id: 'srv-1', name: 'casa', version: '0.1.0', build: 'abc' },
  protocol: 1,
  busy: true,
  network: { enabled: false, host: '127.0.0.1', port: 7420, tls: false },
};
const open = { ...closed, network: { enabled: true, host: '127.0.0.1', port: 7420, tls: false } };

describe('HostComponent', () => {
  test('[HOST-BUS-U01] the server in use: its name, version and whether a turn is running, then the network access', async () => {
    serverAnswering({ 'host:status': ok(closed) });
    const { container } = render(<HostComponent />);
    const view = within(container);
    expect(container.textContent).toBe('');
    expect((await view.findByText('Server in use')).tagName).toBe('P');
    expect(view.getByText('casa').tagName).toBe('SPAN');
    expect(view.getByText('Version 0.1.0').tagName).toBe('SPAN');
    expect(view.getByRole('img', { name: 'Running a turn' }).getAttribute('class')).toBe(
      'size-2 shrink-0 fill-current animate-pulse text-faint',
    );
    expect(view.getByText('Off: only this machine connects.').tagName).toBe('SPAN');
  });

  test('[HOST-BUS-U02] turning the network on sends it to the server and shows the new state', async () => {
    const calls = serverAnswering({ 'host:status': ok(closed), 'host:network': ok(open) });
    const { container } = render(<HostComponent />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Turn on' }));
    expect(
      (await view.findByText('On at ws://127.0.0.1:7420: paired machines connect here.')).tagName,
    ).toBe('SPAN');
    expect(calls).toStrictEqual([
      { channel: 'host:status', input: {} },
      { channel: 'host:network', input: { enabled: true, host: '127.0.0.1', port: 7420 } },
    ]);
  });

  test('[HOST-BUS-U03] a status that fails shows its message instead', async () => {
    serverAnswering({ 'host:status': fail({ code: 'server-offline', message: 'Fora do ar.' }) });
    const { container } = render(<HostComponent />);
    await waitFor(() => expect(container.textContent).toBe('Fora do ar.'));
    expect(container.firstElementChild?.className).toBe('text-xs text-danger');
  });
});
