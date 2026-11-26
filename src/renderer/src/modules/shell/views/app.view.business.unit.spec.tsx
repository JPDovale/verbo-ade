import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { AppView } from './app.view';

/** A ponte de verdade, com o processo principal respondendo por canal. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.imago = bridgeOf(imagoContracts, (channel) => Promise.resolve(answers[channel]));
}

const answers = {
  'window:state': ok({ maximized: false }),
  'agents:list': ok({ agents: [], invalid: [] }),
  'connections:list': ok({ connections: [] }),
  'system:versions': ok({ electron: '44', chrome: '140', node: '24' }),
};

describe('AppView', () => {
  test('[SHAPPV-BUS-U01] opens on the Agents section, inside the window frame', async () => {
    mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    expect(await view.findByText('Nenhum agente ainda.')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.getByLabelText('Agentes').getAttribute('aria-pressed')).toBe('true');
    expect(view.queryByText('Carregando contas…')).toBe(null);
    const frame = container.firstElementChild;
    expect(frame?.className).toBe('flex h-screen flex-col');
    expect(frame?.children[1]?.className).toBe('flex min-h-0 flex-1 flex-row');
    expect(view.getByRole('main').textContent?.startsWith('Agentes')).toBe(true);
  });

  test('[SHAPPV-BUS-U02] switches to the Settings section and back to the Agents section', async () => {
    mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    fireEvent.click(view.getByLabelText('Configurações'));
    expect(await view.findByText('Electron v44')).toBeInstanceOf(HTMLLIElement);
    expect(view.getByLabelText('Configurações').getAttribute('aria-pressed')).toBe('true');
    expect(view.getByRole('main').textContent?.startsWith('Configurações')).toBe(true);
    expect(view.queryByText('Nenhum agente ainda.')).toBe(null);
    fireEvent.click(view.getByLabelText('Agentes'));
    expect(await view.findByText('Nenhum agente ainda.')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.queryByText('Electron v44')).toBe(null);
  });
});
