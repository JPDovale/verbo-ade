import { render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';

/** A ponte respondendo por canal e anotando os canais pedidos (a leitura fica esperando). */
function mainAnswering(answers: Record<string, unknown>): string[] {
  const channels: string[] = [];
  // A leitura fica esperando, como no servidor sem nada novo.
  const table: Record<string, unknown> = { 'terminals:read': new Promise(() => {}), ...answers };
  window.verbo = bridgeOf(verboContracts, (channel) => {
    channels.push(channel);
    return Promise.resolve(table[channel]);
  });
  return channels;
}
import { ShellComponent } from './shell.component';

describe('ShellComponent', () => {
  test('[CSHEL-BUS-U01] a screen for the session, which reads it and tells it the size', async () => {
    const channels = mainAnswering({ 'terminals:resize': ok({ id: 'term-t1' }) });
    const { container, unmount } = render(<ShellComponent id="term-t1" label="Terminal 1" />);
    expect(within(container).getByRole('region', { name: 'Terminal 1' }).tagName).toBe('SECTION');
    await waitFor(() =>
      expect([...new Set(channels)]).toStrictEqual(['terminals:resize', 'terminals:read']),
    );
    unmount();
  });
});
