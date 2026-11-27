import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { HostStatus, Network } from '../../../../../shared/schemas/host.schema';
import { NetworkComponent } from './network.component';

/** O acesso pela rede, com o que ele aplica anotado e a resposta dada. */
function networkOf(network: HostStatus['network'], answer?: AppError) {
  document.documentElement.lang = 'en';
  const applied: Network[] = [];
  const { container } = render(
    <NetworkComponent
      network={network}
      onApply={(access) => {
        applied.push(access);
        return Promise.resolve(answer);
      }}
    />,
  );
  return { view: within(container), applied };
}

const off = { enabled: false, host: '127.0.0.1', port: 7420, tls: false };
const on = { enabled: true, host: '100.64.0.2', port: 7420, tls: true };

describe('NetworkComponent', () => {
  test('[NETW1-BUS-U01] off: says only this machine connects, and Turn on applies the host and port typed', () => {
    const { view, applied } = networkOf(off);
    expect(view.getByText('Off: only this machine connects.').tagName).toBe('SPAN');
    expect(view.queryByRole('button', { name: 'Apply' })).toBe(null);
    fireEvent.change(view.getByLabelText('Host'), { target: { value: ' 100.64.0.2 ' } });
    fireEvent.change(view.getByLabelText('Port'), { target: { value: '7500' } });
    fireEvent.click(view.getByRole('button', { name: 'Turn on' }));
    expect(applied).toStrictEqual([{ enabled: true, host: '100.64.0.2', port: 7500 }]);
  });

  test('[NETW1-BUS-U02] on: says where it listens (wss with TLS), Apply keeps it on and Turn off turns it off', () => {
    const { view, applied } = networkOf(on);
    expect(
      view.getByText('On at wss://100.64.0.2:7420: paired machines connect here.').tagName,
    ).toBe('SPAN');
    fireEvent.click(view.getByRole('button', { name: 'Apply' }));
    fireEvent.click(view.getByRole('button', { name: 'Turn off' }));
    expect(applied).toStrictEqual([
      { enabled: true, host: '100.64.0.2', port: 7420 },
      { enabled: false, host: '100.64.0.2', port: 7420 },
    ]);
  });

  test('[NETW1-BUS-U03] a port that is not a port is refused before applying; a refusal from the server shows its message', async () => {
    const { view, applied } = networkOf(off, { code: 'network-busy', message: 'Porta ocupada.' });
    fireEvent.change(view.getByLabelText('Port'), { target: { value: '70000' } });
    fireEvent.click(view.getByRole('button', { name: 'Turn on' }));
    expect(view.getByText('The port is a number from 1 to 65535.').className).toBe(
      'text-xs text-danger',
    );
    expect(applied).toStrictEqual([]);
    fireEvent.change(view.getByLabelText('Port'), { target: { value: '7420' } });
    fireEvent.click(view.getByRole('button', { name: 'Turn on' }));
    await waitFor(() =>
      expect(view.getByText('Porta ocupada.').className).toBe('text-xs text-danger'),
    );
    expect(applied).toStrictEqual([{ enabled: true, host: '127.0.0.1', port: 7420 }]);
  });
});
