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
const altair: Agent = {
  slug: 'altair',
  name: 'Escritor',
  description: '',
  codename: 'Altair',
  avatar: { shape: 'flower', color: 'pink' },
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
const triage: Room = { ...review, slug: 'triage', name: 'Triagem', brief: 'Triar.' };
const agentsList = ok({ agents: [vega, sirius, altair], invalid: [] });

describe('PanelComponent (rooms)', () => {
  test('[RMPANC-BUS-U01] with no rooms, opens straight on the creation of the first, its draft in the bar', async () => {
    mainAnswering({ 'rooms:list': ok({ rooms: [], invalid: [] }), 'agents:list': agentsList });
    const { container } = render(<PanelComponent />);
    const view = within(container);
    expect(await view.findByText('Your first room')).toBeInstanceOf(HTMLParagraphElement);
    expect(view.getByRole('navigation', { name: 'Rooms' }).textContent).toBe('RoomsNew roomnew');
    expect(await view.findAllByRole('button', { name: 'Add' })).toHaveLength(3);
  });

  test('[RMPANC-BUS-U02] lists the rooms and opens the first; another opens on press', async () => {
    mainAnswering({
      'rooms:list': ok({ rooms: [review, triage], invalid: [] }),
      'agents:list': agentsList,
    });
    const { container } = render(<PanelComponent />);
    const view = within(container);
    const first = await view.findByRole('button', { name: 'Revisão' });
    expect(first.getAttribute('aria-current')).toBe('page');
    expect(view.getByText('Revisar.').tagName).toBe('P');
    fireEvent.click(view.getByRole('button', { name: 'Triagem' }));
    expect(view.getByText('Triar.').tagName).toBe('P');
  });

  test('[RMPANC-BUS-U03] the + opens a new room on the screen, the draft named live in the bar; Cancel goes back', async () => {
    mainAnswering({
      'rooms:list': ok({ rooms: [review], invalid: [] }),
      'agents:list': agentsList,
    });
    const { container } = render(<PanelComponent />);
    const view = within(container);
    await view.findByRole('button', { name: 'Revisão' });
    fireEvent.click(view.getByRole('button', { name: 'New room' }));
    fireEvent.change(view.getByLabelText('Room name'), { target: { value: 'Triagem' } });
    expect(view.getByRole('button', { name: 'Triagem new' }).getAttribute('aria-current')).toBe(
      'page',
    );
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(view.getByText('Revisar.').tagName).toBe('P');
  });

  test('[RMPANC-BUS-U04] a created room joins the bar and opens; a deleted one leaves', async () => {
    const answers: Record<string, unknown> = {
      'rooms:list': ok({ rooms: [], invalid: [] }),
      'rooms:save': ok(review),
      'rooms:remove': ok({ slug: 'review' }),
      'agents:list': agentsList,
    };
    const calls = mainAnswering(answers);
    const { container } = render(<PanelComponent />);
    const view = within(container);
    await view.findByText('Your first room');
    fireEvent.change(view.getByLabelText('Room name'), { target: { value: 'Revisão' } });
    fireEvent.click((await view.findAllByRole('button', { name: 'Add' }))[0] ?? container);
    answers['rooms:list'] = ok({ rooms: [review], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Create room' }));
    expect(await view.findByText('Revisar.')).toBeInstanceOf(HTMLParagraphElement);
    answers['rooms:list'] = ok({ rooms: [], invalid: [] });
    fireEvent.click(view.getByRole('button', { name: 'Delete room' }));
    await waitFor(() => expect(view.queryByText('Revisar.')).toBe(null));
    expect(
      calls.filter((call) => call.channel.startsWith('rooms:')).map((call) => call.channel),
    ).toStrictEqual(['rooms:list', 'rooms:save', 'rooms:list', 'rooms:remove', 'rooms:list']);
  });

  test('[RMPANC-BUS-U05] says when the rooms could not be read', async () => {
    mainAnswering({
      'rooms:list': fail({ code: 'unreadable', message: 'Sem pasta.' }),
      'agents:list': agentsList,
    });
    const { container } = render(<PanelComponent />);
    expect((await within(container).findByText('Could not read the rooms.')).className).toBe(
      'text-sm text-danger',
    );
  });
});
