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
import { OutputComponent } from './output.component';

describe('OutputComponent', () => {
  test('[COUTP-BUS-U01] a read only screen with the output of the application', async () => {
    document.documentElement.lang = 'en';
    const channels = mainAnswering({ 'sandboxes:log': ok({ text: 'VITE ready' }) });
    const { container, unmount } = render(<OutputComponent source={{ sandbox: 'loja' }} />);
    const screen = within(container).getByRole('region', { name: 'Application output' });
    await waitFor(() =>
      expect(screen.querySelector('.xterm-rows')?.firstElementChild?.textContent?.trim()).toBe(
        'VITE ready',
      ),
    );
    expect(channels).toStrictEqual(['sandboxes:log']);
    unmount();
  });
});
