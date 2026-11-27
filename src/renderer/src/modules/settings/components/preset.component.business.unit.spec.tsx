import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { McpServer } from '../../../../../shared/schemas/mcp.schema';
import type { Preset } from '../hooks/use-catalog.hook';
import { PresetComponent } from './preset.component';

const MEMORY: Preset = {
  id: 'memory',
  name: 'Memory',
  description: 'Uma memória.',
  fields: [],
  build: () => ({ name: 'memory', transport: 'stdio', command: 'npx', args: ['m'], env: {} }),
};
const TOKENED: Preset = {
  id: 'stripe',
  name: 'Stripe',
  description: 'Pagamentos.',
  fields: [{ key: 'token', label: 'Secret key', secret: true, optional: false }],
  build: (values) => ({
    name: 'stripe',
    transport: 'http',
    url: 'https://mcp.stripe.com',
    headers: { Authorization: `Bearer ${values['token'] ?? ''}` },
  }),
};

/** A linha do catálogo, com o que ela conecta anotado e a resposta dada. */
function presetOf(preset: Preset, installed: boolean, answer?: AppError) {
  document.documentElement.lang = 'en';
  const installs: McpServer[] = [];
  const { container } = render(
    <PresetComponent
      installed={installed}
      onInstall={(server) => {
        installs.push(server);
        return Promise.resolve(answer);
      }}
      preset={preset}
    />,
  );
  return { view: within(container), container, installs };
}

describe('PresetComponent', () => {
  test('[STPRSC-BUS-U01] the initial, the name and what it does; Connect connects at once when nothing is asked', () => {
    const { view, container, installs } = presetOf(MEMORY, false);
    expect(container.textContent).toBe('MemoryUma memória.Connect');
    expect(container.querySelector('section > div > span svg')?.getAttribute('class')).toBe(
      'lucide lucide-brain size-5 text-text',
    );
    fireEvent.click(view.getByRole('button', { name: 'Connect' }));
    expect(installs).toStrictEqual([
      { name: 'memory', transport: 'stdio', command: 'npx', args: ['m'], env: {} },
    ]);
  });

  test('[STPRSC-BUS-U02] already in the account, a check instead of Connect', () => {
    const { view, container } = presetOf(MEMORY, true);
    expect(container.textContent).toBe('MemoryUma memória.Connected');
    expect(view.queryByRole('button', { name: 'Connect' })).toBe(null);
  });

  test('[STPRSC-BUS-U03] a server that asks for a token opens its fields; connect only with the token, and what fails stays', async () => {
    const { view, installs } = presetOf(TOKENED, false, {
      code: 'denied',
      message: 'Sem chaveiro.',
    });
    fireEvent.click(view.getByRole('button', { name: 'Connect' }));
    const connect = view.getByRole('button', { name: 'Connect' });
    expect(connect.hasAttribute('disabled')).toBe(true);
    expect(view.getByLabelText('Secret key').getAttribute('type')).toBe('password');
    fireEvent.change(view.getByLabelText('Secret key'), { target: { value: 'sk-1' } });
    fireEvent.click(connect);
    expect((await view.findByText('Sem chaveiro.')).className).toBe('text-xs text-danger');
    expect(installs).toStrictEqual([
      {
        name: 'stripe',
        transport: 'http',
        url: 'https://mcp.stripe.com',
        headers: { Authorization: 'Bearer sk-1' },
      },
    ]);
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(view.queryByLabelText('Secret key')).toBe(null));
  });
});
