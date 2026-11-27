import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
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

const runtime: Agent['runtime'] = {
  provider: 'claude-code',
  model: 'claude-opus-5-5',
  effort: 'high',
  permissionMode: 'default',
  allowedTools: [],
  disallowedTools: [],
};
const vega: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  codename: 'Vega',
  avatar: { shape: 'hexa', color: 'cyan' },
  runtime,
  systemPrompt: '',
};
const sirius: Agent = {
  slug: 'sirius',
  name: 'Sirius',
  description: '',
  codename: 'Sirius',
  avatar: { shape: 'sun', color: 'amber' },
  runtime,
  systemPrompt: '',
};
const review: Room = {
  slug: 'review',
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega', 'sirius'],
  links: [{ from: 'vega', to: 'sirius', kind: 'call' }],
  brief: 'Revisar.',
};

const listed = {
  'agents:list': ok({ agents: [vega, sirius], invalid: [] }),
  'rooms:list': ok({ rooms: [review], invalid: [] }),
};

/** O texto do cabeçalho de cada janela, na ordem. */
function windowsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('header')).map((header) => header.textContent);
}

describe('PanelComponent', () => {
  test('[PANE0-BUS-U01] opens on the welcome, with the agents and the rooms in the sidebar', async () => {
    mainAnswering(listed);
    const { container } = render(<PanelComponent collapsed={false} />);
    const view = within(container);
    expect(await view.findByText('Welcome to Imago')).toBeInstanceOf(HTMLParagraphElement);
    await view.findByRole('button', { name: 'Revisão' });
    expect(windowsOf(container)).toStrictEqual(['Imago']);
    expect(view.getByRole('button', { name: 'Create a new agent' }).tagName).toBe('BUTTON');
    expect(view.getByRole('navigation', { name: 'Agents' }).textContent).toBe(
      'AgentsRevisoraVegaSiriusRoomsRevisão',
    );
  });

  test('[PANE0-BUS-U02] an agent or a room opens in the main window', async () => {
    mainAnswering(listed);
    const { container } = render(<PanelComponent collapsed={false} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Revisora Vega' }));
    expect(windowsOf(container)).toStrictEqual(['RevisoraVega']);
    fireEvent.click(view.getByRole('button', { name: 'Revisão' }));
    expect(windowsOf(container)).toStrictEqual(['Revisão']);
    expect(view.getByRole('button', { name: 'Revisão' }).getAttribute('aria-current')).toBe('page');
    expect(view.getByText('Revisar.').tagName).toBe('P');
  });

  test('[PANE0-BUS-U03] creating an agent opens a floating window beside the main one; closing it keeps the main', async () => {
    mainAnswering(listed);
    const { container } = render(<PanelComponent collapsed={false} random={() => 0} />);
    const view = within(container);
    fireEvent.click(await view.findByRole('button', { name: 'Create a new agent' }));
    expect(windowsOf(container)).toStrictEqual(['Imago', 'AcamarNew agent']);
    expect(view.getByRole('button', { name: 'Acamar new' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(view.getByText('New agent', { selector: 'p' }).tagName).toBe('P');
    fireEvent.click(view.getAllByRole('button', { name: 'Close' })[0] ?? container);
    expect(windowsOf(container)).toStrictEqual(['Imago']);
    expect(view.queryByRole('button', { name: 'Acamar new' })).toBe(null);
  });

  test('[PANE0-BUS-U04] a created agent closes its window and opens in the main one', async () => {
    const answers: Record<string, unknown> = { ...listed, 'agents:save': ok(vega) };
    const calls = mainAnswering(answers);
    const { container } = render(<PanelComponent collapsed={false} random={() => 0} />);
    const view = within(container);
    await view.findByRole('button', { name: 'Revisora Vega' });
    fireEvent.click(view.getByRole('button', { name: 'New agent' }));
    const acamar: Agent = { ...vega, slug: 'acamar', name: 'Acamar', codename: 'Acamar' };
    answers['agents:list'] = ok({ agents: [acamar, vega, sirius], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Create agent' }));
    await waitFor(() => expect(windowsOf(container)).toStrictEqual(['Acamar']));
    expect(calls.filter((call) => call.channel === 'agents:save')).toHaveLength(1);
    expect(view.getByRole('button', { name: 'Acamar' }).getAttribute('aria-current')).toBe('page');
  });

  test('[PANE0-BUS-U05] creating a room opens its window; a created room opens, and deleting it goes back to the welcome', async () => {
    const answers: Record<string, unknown> = {
      ...listed,
      'rooms:list': ok({ rooms: [], invalid: [] }),
      'rooms:save': ok(review),
      'rooms:remove': ok({ slug: 'review' }),
    };
    mainAnswering(answers);
    const { container } = render(<PanelComponent collapsed={false} />);
    const view = within(container);
    await view.findByRole('button', { name: 'Revisora Vega' });
    fireEvent.click(view.getByRole('button', { name: 'New room' }));
    fireEvent.change(view.getByLabelText('Room name'), { target: { value: 'Review' } });
    expect(windowsOf(container)).toStrictEqual(['Imago', 'Review']);
    fireEvent.click(view.getAllByRole('button', { name: 'Add' })[0] ?? container);
    answers['rooms:list'] = ok({ rooms: [review], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Create room' }));
    await waitFor(() => expect(windowsOf(container)).toStrictEqual(['Revisão']));
    fireEvent.click(view.getByRole('button', { name: 'Delete room' }));
    expect(windowsOf(container)).toStrictEqual(['Imago']);
  });

  test('[PANE0-BUS-U06] collapsed, only the windows show; and a failed read is said in the main window', async () => {
    mainAnswering({
      ...listed,
      'agents:list': fail({ code: 'unreadable', message: 'Sem pasta.' }),
    });
    const { container } = render(<PanelComponent collapsed />);
    const view = within(container);
    expect((await view.findByText('Could not read the agents.')).className).toBe(
      'text-sm text-danger',
    );
    expect(view.queryByRole('navigation')).toBe(null);
  });
});
