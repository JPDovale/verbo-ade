import { fireEvent, render, waitFor, within } from '@testing-library/react';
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
import { SectionComponent } from './section.component';

const one = { id: 'term-t1', sandbox: 'loja', number: 1, exited: false };
const two = { ...one, id: 'term-t2', number: 2 };

/** Os nomes das telas à mostra, de cima para baixo. */
function screens(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll('section section')].map((screen) =>
    screen.getAttribute('aria-label'),
  );
}

function section(running: boolean, hidden: string[] = []) {
  document.documentElement.lang = 'en';
  return render(
    <SectionComponent
      name="main"
      onHide={() => hidden.push('hide')}
      running={running}
      sandbox="loja"
    />,
  );
}

describe('SectionComponent', () => {
  test('[CSECT-BUS-U01] with the application up, opens on its output; a new terminal comes on top of it', async () => {
    const answers: Record<string, unknown> = {
      'terminals:list': ok({ terminals: [] }),
      'terminals:open': ok(one),
      'sandboxes:log': ok({ text: '' }),
    };
    const channels = mainAnswering(answers);
    const hidden: string[] = [];
    const { container, unmount } = section(true, hidden);
    const view = within(container);
    await waitFor(() =>
      expect(channels.filter((channel) => channel === 'terminals:list')).toHaveLength(1),
    );
    expect(screens(container)).toStrictEqual(['Application output']);
    fireEvent.click(view.getByRole('button', { name: 'New terminal' }));
    await waitFor(() => expect(screens(container)).toStrictEqual(['Terminal 1']));
    fireEvent.click(view.getByRole('button', { name: 'Hide the terminal' }));
    expect(hidden).toStrictEqual(['hide']);
    unmount();
  });

  test('[CSECT-BUS-U02] stopped and with no terminal, opens the first one', async () => {
    const channels = mainAnswering({
      'terminals:list': ok({ terminals: [] }),
      'terminals:open': ok(one),
    });
    const { container, unmount } = section(false);
    await waitFor(() => expect(screens(container)).toStrictEqual(['Terminal 1']));
    expect(channels.filter((channel) => channel === 'terminals:open')).toHaveLength(1);
    unmount();
  });

  test('[CSECT-BUS-U03] splits the section in two screens, the new terminal below, and closes it', async () => {
    mainAnswering({
      'terminals:list': ok({ terminals: [] }),
      'terminals:open': ok(two),
      'terminals:close': ok({ id: 'term-t2' }),
      'sandboxes:log': ok({ text: '' }),
    });
    const { container, unmount } = section(true);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Split' }));
    await waitFor(() =>
      expect(screens(container)).toStrictEqual(['Application output', 'Terminal 2']),
    );
    fireEvent.click(view.getByRole('button', { name: 'Close terminal 2' }));
    expect(screens(container)).toStrictEqual(['Application output']);
    unmount();
  });

  test('[CSECT-BUS-U04] closing the terminal on top goes back to the application output', async () => {
    mainAnswering({
      'terminals:list': ok({ terminals: [one, two] }),
      'terminals:close': ok({ id: 'term-t2' }),
      'sandboxes:log': ok({ text: '' }),
    });
    const { container, unmount } = section(false);
    const view = within(container);
    await waitFor(() => expect(screens(container)).toStrictEqual(['Terminal 2']));
    fireEvent.click(view.getByRole('button', { name: 'Close terminal 2' }));
    expect(screens(container)).toStrictEqual(['Application output']);
    unmount();
  });

  test('[CSECT-BUS-U05] maximizes over everything, without the divider, and restores', () => {
    mainAnswering({ 'terminals:list': ok({ terminals: [] }), 'sandboxes:log': ok({ text: '' }) });
    localStorage.clear();
    const { container, unmount } = section(true);
    const view = within(container);
    const drawer = view.getByRole('region', { name: 'Terminal · main' });
    expect(view.getByRole('separator', { name: 'Resize the terminal' }).tagName).toBe('HR');
    fireEvent.click(view.getByRole('button', { name: 'Maximize the terminal' }));
    expect(drawer.className).toBe('flex flex-col absolute inset-0 z-20 bg-canvas');
    expect(view.queryByRole('separator')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Restore the terminal' }));
    expect(drawer.className).toBe('flex flex-col min-w-0 border-l border-line w-20/48');
    unmount();
  });
});
