import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { AppView } from './app.view';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const answers = {
  'window:state': ok({ maximized: false }),
  'settings:appearance': ok({ theme: 'nord' }),
  'settings:theme': ok({ theme: 'dracula' }),
  'agents:list': ok({ agents: [], invalid: [] }),
  'connections:list': ok({ connections: [] }),
  'system:versions': ok({ electron: '44', chrome: '140', node: '24' }),
};

describe('AppView', () => {
  test('[SHAPPV-BUS-U01] opens on the Agents section, inside the window frame, in the saved theme', async () => {
    mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    expect(await view.findByText('Nenhum agente ainda.')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.getByLabelText('Agentes').getAttribute('aria-pressed')).toBe('true');
    const frame = container.firstElementChild;
    expect(frame?.className).toBe('flex h-screen flex-col');
    expect(frame?.children[1]?.className).toBe('flex min-h-0 flex-1 flex-row');
    expect(view.getByRole('main').textContent?.startsWith('Agentes')).toBe(true);
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('nord'));
  });

  test('[SHAPPV-BUS-U02] switches to the Settings section and back to the Agents section', async () => {
    mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    const settings = view.getByRole('button', { name: 'Configurações' });
    fireEvent.click(settings);
    expect(await view.findByText('Electron v44')).toBeInstanceOf(HTMLLIElement);
    expect(settings.getAttribute('aria-pressed')).toBe('true');
    expect(view.getByRole('main').textContent?.startsWith('Conexões')).toBe(true);
    expect(view.queryByText('Nenhum agente ainda.')).toBe(null);
    fireEvent.click(view.getByLabelText('Agentes'));
    expect(await view.findByText('Nenhum agente ainda.')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.queryByText('Electron v44')).toBe(null);
  });

  test('[SHAPPV-BUS-U03] a theme chosen in Aparência is applied to the page and saved', async () => {
    const calls = mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('nord'));
    fireEvent.click(view.getByRole('button', { name: 'Configurações' }));
    fireEvent.click(view.getByText('Aparência'));
    fireEvent.click(view.getByText('Dracula'));
    expect(document.documentElement.dataset['theme']).toBe('dracula');
    expect(view.getByText('Dracula').closest('button')?.getAttribute('aria-pressed')).toBe('true');
    expect(calls.filter((call) => call.channel.startsWith('settings:'))).toStrictEqual([
      { channel: 'settings:appearance', input: {} },
      { channel: 'settings:theme', input: { theme: 'dracula' } },
    ]);
  });
});
