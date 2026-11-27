import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { DevicesComponent } from './devices.component';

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

const laptop = {
  id: 'dev-1',
  name: 'notebook',
  paired: '2026-11-20T10:00:00.000Z',
  seen: null,
};

describe('DevicesComponent', () => {
  test('[DEVICE-BUS-U01] no machine paired yet: says so, and a new code shows with how long it is valid', async () => {
    const calls = serverAnswering({
      'devices:list': ok({ devices: [] }),
      'devices:pair': ok({ code: 'K7P2-QX', minutes: 10 }),
    });
    const { container } = render(<DevicesComponent />);
    const view = within(container);
    expect((await view.findByText('No machine paired yet.')).tagName).toBe('SPAN');
    expect(view.queryByText('K7P2-QX')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'New code' }));
    expect((await view.findByText('K7P2-QX')).className).toBe(
      'min-w-0 truncate text-base font-semibold text-text',
    );
    expect(view.getByText('Valid once, for 10 min.').tagName).toBe('SPAN');
    expect(calls).toStrictEqual([
      { channel: 'devices:list', input: {} },
      { channel: 'devices:pair', input: {} },
      { channel: 'devices:list', input: {} },
    ]);
  });

  test('[DEVICE-BUS-U02] a paired machine shows its name and date, and revoke drops it', async () => {
    const answers: Record<string, unknown> = {
      'devices:list': ok({ devices: [laptop] }),
      'devices:revoke': ok({ id: 'dev-1' }),
    };
    const calls = serverAnswering(answers);
    const { container } = render(<DevicesComponent />);
    const view = within(container);
    expect((await view.findByText('notebook')).tagName).toBe('SPAN');
    expect(view.getByText('Paired on 2026-11-20').tagName).toBe('SPAN');
    answers['devices:list'] = ok({ devices: [] });
    fireEvent.click(view.getByRole('button', { name: 'Revoke' }));
    expect((await view.findByText('No machine paired yet.')).tagName).toBe('SPAN');
    expect(calls).toStrictEqual([
      { channel: 'devices:list', input: {} },
      { channel: 'devices:revoke', input: { id: 'dev-1' } },
      { channel: 'devices:list', input: {} },
    ]);
  });

  test('[DEVICE-BUS-U03] a refused code and a list that fails show their messages', async () => {
    serverAnswering({
      'devices:list': fail({ code: 'devices-unreadable', message: 'Sem arquivo.' }),
      'devices:pair': fail({ code: 'pairing-failed', message: 'Sem código.' }),
    });
    const { container } = render(<DevicesComponent />);
    const view = within(container);
    expect((await view.findByText('Sem arquivo.')).className).toBe('text-xs text-danger');
    fireEvent.click(view.getByRole('button', { name: 'New code' }));
    await waitFor(() =>
      expect(view.getByText('Sem código.').className).toBe('text-xs text-danger'),
    );
  });
});
