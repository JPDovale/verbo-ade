import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { AppView } from './app.view';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** O navegador embutido, sem abas nem agente mexendo nele (o painel o relê). */
const QUIET: Record<string, unknown> = {
  'browser:state': ok({ tabs: [], active: null, driven: 0 }),
};

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve({ ...QUIET, ...answers }[channel]);
  });
  return calls;
}

const answers = {
  'window:state': ok({ maximized: false }),
  'settings:appearance': ok({ theme: 'nord' }),
  'settings:theme': ok({ theme: 'dracula' }),
  'settings:language': ok({ theme: 'nord', language: 'pt' }),
  'connections:list': ok({ connections: [] }),
  'agents:list': ok({ agents: [], invalid: [] }),
  'rooms:list': ok({ rooms: [], invalid: [] }),
  'chats:list': ok({ chats: [], invalid: [] }),
  'projects:list': ok({ projects: [], invalid: [] }),
  'settings:composer': ok({}),
  'connections:usage': ok({ accounts: [] }),
  'chats:activity': ok({ working: [], asking: [], unread: [] }),
  'sandboxes:list': ok({ sandboxes: [] }),
  'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
  'projects:mine': ok({ person: 'ana', runtimes: {}, accounts: {} }),
};

const CHAT_RUNTIME = {
  provider: 'codex',
  model: 'gpt-6.2-sol',
  reasoningEffort: 'high',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
} as const;

const STAGE = 'flex mr-2 mb-2 min-w-0 flex-1 flex-row';

describe('AppView', () => {
  test('[SHAPPV-BUS-U01] opens on the work section, on the welcome that asks to connect an account, in the saved theme and in English', async () => {
    mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('nord'));
    expect(view.getByRole('button', { name: 'Agents' }).getAttribute('aria-pressed')).toBe('true');
    expect((await view.findByRole('button', { name: 'Connect an account' })).tagName).toBe(
      'BUTTON',
    );
    const root = container.firstElementChild;
    expect(root?.className).toBe('flex h-screen flex-col');
    expect(root?.children[1]?.className).toBe('flex min-h-0 flex-1 flex-row');
    expect(root?.children[1]?.children[1]?.className).toBe(STAGE);
    expect(root?.children[1]?.children[1]?.children).toHaveLength(2);
    expect(document.documentElement.lang).toBe('en');
  });

  test('[SHAPPV-BUS-U02] switches to the Settings section and back to the Agents section', async () => {
    mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    const settings = view.getByRole('button', { name: 'Settings' });
    fireEvent.click(settings);
    expect(await view.findByText('Codex')).toBeInstanceOf(HTMLSpanElement);
    expect(settings.getAttribute('aria-pressed')).toBe('true');
    expect(view.getByRole('banner').textContent).toBe('Connections');
    expect(view.getByLabelText('Agents').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(view.getByLabelText('Agents'));
    expect(await view.findByText('Welcome to Verbo ADE')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.queryByText('Codex')).toBe(null);
  });

  test('[SHAPPV-BUS-U03] a theme chosen in Appearance is applied to the page and saved', async () => {
    const calls = mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('nord'));
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    fireEvent.click(view.getByText('Appearance'));
    fireEvent.click(view.getByRole('button', { name: 'Theme' }));
    fireEvent.click(view.getByText('Dracula'));
    expect(document.documentElement.dataset['theme']).toBe('dracula');
    fireEvent.click(view.getByRole('button', { name: 'Theme' }));
    expect(view.getByRole('button', { name: 'Dracula' }).getAttribute('aria-pressed')).toBe('true');
    expect(calls.filter((call) => call.channel.startsWith('settings:'))).toStrictEqual([
      { channel: 'settings:appearance', input: {} },
      { channel: 'settings:theme', input: { theme: 'dracula' } },
    ]);
  });

  test('[SHAPPV-BUS-U04] a saved font is applied to the page through --font-app', async () => {
    mainAnswering({ ...answers, 'settings:appearance': ok({ font: 'Fira Sans' }) });
    render(<AppView />);
    await waitFor(() =>
      expect(document.documentElement.style.getPropertyValue('--font-app')).toBe(
        '"Fira Sans", sans-serif',
      ),
    );
  });

  test('[SHAPPV-BUS-U05] choosing Português turns the whole interface to Portuguese and saves it', async () => {
    const calls = mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    await waitFor(() => expect(document.documentElement.dataset['theme']).toBe('nord'));
    fireEvent.click(view.getByRole('button', { name: 'Settings' }));
    fireEvent.click(view.getByText('Appearance'));
    fireEvent.click(view.getByRole('button', { name: 'Language' }));
    fireEvent.click(view.getByText('Português'));
    expect(await view.findByText('Aparência', { selector: 'header span' })).toBeInstanceOf(
      HTMLSpanElement,
    );
    expect(document.documentElement.lang).toBe('pt');
    expect(view.getByLabelText('Agentes').getAttribute('aria-pressed')).toBe('false');
    expect(view.getByRole('button', { name: 'Configurações' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(calls.filter((call) => call.channel === 'settings:language')).toStrictEqual([
      { channel: 'settings:language', input: { language: 'pt' } },
    ]);
  });

  test('[SHAPPV-BUS-U06] the toggle above the sections hides the sidebar and shows it again', async () => {
    mainAnswering(answers);
    const { container } = render(<AppView />);
    const view = within(container);
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    fireEvent.click(view.getByRole('button', { name: 'Agents' }));
    expect(await view.findByRole('navigation', { name: 'Agents' })).toBeInstanceOf(HTMLElement);
    fireEvent.click(view.getByRole('button', { name: 'Hide the sidebar' }));
    expect(view.queryByRole('navigation')).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Show the sidebar' }));
    expect(view.getByRole('navigation', { name: 'Agents' })).toBeInstanceOf(HTMLElement);
  });

  test('[SHAPPV-BUS-U07] with a provider connected, the welcome starts a chat in its window, with the box to write it, and the chats sit above the agents', async () => {
    mainAnswering({
      ...answers,
      'connections:list': ok({
        connections: [
          { id: 'codex-pessoal', provider: 'codex', label: 'Pessoal', auth: 'subscription' },
        ],
      }),
    });
    const { container } = render(<AppView />);
    const view = within(container);
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    expect(view.getByRole('button', { name: 'Agents' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(await view.findByText('New chat', { selector: 'button' }));
    expect(await view.findByText('A chat of its own')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.getByRole('navigation', { name: 'Agents' }).textContent).toBe(
      'WorkspacePersonal~/.verbo-adeBrowserChatsNew chatAgentsRooms',
    );
    expect(view.getByLabelText('Message').tagName).toBe('TEXTAREA');
  });

  test('[SHAPPV-BUS-U08] choosing a project shows its agents and only its chats; Personal goes back', async () => {
    const shop = '/home/ana/loja';
    const chat = { title: '', runtime: CHAT_RUNTIME, createdAt: '2026-11-27T09:00:00.000Z' };
    const calls = mainAnswering({
      ...answers,
      'chats:activity': ok({ working: [], asking: [], unread: [] }),
      'projects:list': ok({ projects: [{ path: shop, name: 'Loja', person: 'ana' }], invalid: [] }),
      'chats:list': ok({
        chats: [
          { ...chat, id: 'pessoal', title: 'Do dia a dia' },
          { ...chat, id: 'loja', title: 'Da loja', project: shop },
        ],
        invalid: [],
      }),
    });
    const { container } = render(<AppView />);
    const view = within(container);
    expect(await view.findByText('Do dia a dia')).toBeInstanceOf(HTMLElement);
    expect(view.queryByText('Da loja')).toBe(null);
    fireEvent.click(await view.findByText('Loja'));
    expect(await view.findByText('Da loja')).toBeInstanceOf(HTMLElement);
    expect(view.queryByText('Do dia a dia')).toBe(null);
    const inputsOf = (channel: string): unknown[] =>
      calls.filter((call) => call.channel === channel).map((call) => call.input);
    await waitFor(() => expect(inputsOf('agents:list')).toStrictEqual([{}, { project: shop }]));
    expect(inputsOf('rooms:list')).toStrictEqual([{}, { project: shop }]);
    fireEvent.click(view.getByText('Personal'));
    expect(await view.findByText('Do dia a dia')).toBeInstanceOf(HTMLElement);
  });
});
