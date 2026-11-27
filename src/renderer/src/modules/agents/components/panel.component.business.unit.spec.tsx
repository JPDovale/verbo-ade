import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { PanelComponent } from './panel.component';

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

const runtime = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
} as const;
const vega = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  avatar: { shape: 'hexa', color: 'cyan' },
  runtime,
  systemPrompt: 'Revisa PRs.',
} as const;
const sirius = {
  slug: 'sirius',
  name: 'Sirius',
  description: '',
  codename: 'Sirius',
  avatar: { shape: 'sun', color: 'amber' },
  runtime,
  systemPrompt: 'Escreve testes.',
} as const;

describe('PanelComponent', () => {
  test('[PANE0-BUS-U01] with no agents, opens straight on the creation of the first, its draft in the bar', async () => {
    mainAnswering({ 'agents:list': ok({ agents: [], invalid: [] }) });
    const { container } = render(<PanelComponent random={() => 0} />);
    const view = within(container);
    expect(await view.findByText('Your first agent')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.getByRole('navigation', { name: 'Agents' }).textContent).toBe('AgentsAcamarnew');
    expect(view.getByRole('button', { name: 'New agent' }).hasAttribute('disabled')).toBe(true);
    expect(view.queryByRole('dialog')).toBe(null);
  });

  test('[PANE0-BUS-U02] lists the agents in the bar, with the codename beside a chosen name, and opens the first', async () => {
    mainAnswering({ 'agents:list': ok({ agents: [vega, sirius], invalid: [] }) });
    const { container } = render(<PanelComponent />);
    const view = within(container);
    const first = await view.findByRole('button', { name: 'Revisora Vega' });
    expect(first.getAttribute('aria-current')).toBe('page');
    expect(view.getByRole('button', { name: 'Sirius' }).getAttribute('aria-current')).toBe(null);
    expect(view.getByRole('main').textContent).toBe(
      'RevisoraCodename: Vegaclaude-opus-5-5 · HighWhat this agent doesRevisa PRs.',
    );
    fireEvent.click(view.getByRole('button', { name: 'Sirius' }));
    expect(view.getByText('Escreve testes.').tagName).toBe('P');
  });

  test('[PANE0-BUS-U03] the + opens the creation on the screen; cancelling goes back to the agent', async () => {
    mainAnswering({ 'agents:list': ok({ agents: [vega], invalid: [] }) });
    const { container } = render(<PanelComponent random={() => 0} />);
    const view = within(container);
    await view.findByRole('button', { name: 'Revisora Vega' });
    fireEvent.click(view.getByRole('button', { name: 'New agent' }));
    expect(view.getByText('New agent', { selector: 'p' }).tagName).toBe('P');
    expect(view.getByRole('button', { name: 'Acamar new' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(view.getByRole('button', { name: 'Revisora Vega' }).getAttribute('aria-current')).toBe(
      null,
    );
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(view.getByText('Revisa PRs.').tagName).toBe('P');
    expect(view.queryByRole('button', { name: 'Acamar new' })).toBe(null);
  });

  test('[PANE0-BUS-U04] a created agent joins the bar and opens', async () => {
    const answers: Record<string, unknown> = {
      'agents:list': ok({ agents: [], invalid: [] }),
      'agents:save': ok(sirius),
    };
    const calls = mainAnswering(answers);
    const { container } = render(<PanelComponent random={() => 0} />);
    const view = within(container);
    await view.findByText('Your first agent');
    answers['agents:list'] = ok({ agents: [sirius], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Create agent' }));
    await waitFor(() => expect(view.queryByText('Your first agent')).toBe(null));
    expect(calls.map((call) => call.channel)).toStrictEqual([
      'agents:list',
      'agents:save',
      'agents:list',
    ]);
    expect(view.getByRole('button', { name: 'Sirius' }).getAttribute('aria-current')).toBe('page');
  });

  test('[PANE0-BUS-U05] says when the agents could not be read', async () => {
    mainAnswering({ 'agents:list': fail({ code: 'unreadable', message: 'Sem pasta.' }) });
    const { container } = render(<PanelComponent />);
    const view = within(container);
    expect((await view.findByText('Could not read the agents.')).className).toBe(
      'text-sm text-danger',
    );
    expect(view.queryByText('Your first agent')).toBe(null);
  });
});
