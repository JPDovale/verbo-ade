import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { RoomComponent } from './room.component';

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
  avatar: { icon: 'hexagon', color: 'cyan' },
  runtime,
  systemPrompt: '',
};
const sirius: Agent = {
  slug: 'sirius',
  name: 'Sirius',
  description: '',
  codename: 'Sirius',
  avatar: { icon: 'sun-medium', color: 'amber' },
  runtime,
  systemPrompt: '',
};
const altair: Agent = {
  slug: 'altair',
  name: 'Escritor',
  description: '',
  codename: 'Altair',
  avatar: { icon: 'flower', color: 'pink' },
  runtime,
  systemPrompt: '',
};
const review: Room = {
  slug: 'review',
  name: 'Revisão',
  description: '',
  lead: 'sirius',
  members: ['vega', 'sirius'],
  links: [
    { from: 'vega', to: 'sirius', kind: 'call' },
    { from: 'sirius', to: 'vega', kind: 'report' },
  ],
  brief: 'Revisar os PRs.',
};

describe('RoomComponent', () => {
  test('[RMROMC-BUS-U01] shows the mission, the agents with the lead, and each link face to face', () => {
    const { container } = render(<RoomComponent agents={[vega, sirius, altair]} room={review} />);
    const view = within(container);
    expect(view.getByText('Revisar os PRs.').className).toBe('text-sm text-text');
    expect(
      Array.from(container.querySelectorAll('div.min-h-11')).map((row) => row.textContent),
    ).toStrictEqual([
      'RevisoraVega',
      'SiriusLead',
      'RevisoraVegacallsSirius',
      'Siriusreports toRevisoraVega',
    ]);
    expect(view.queryByText('Escritor')).toBe(null);
    expect(view.getByText('Lead').className).toBe('min-w-0 truncate text-xs text-muted');
  });

  test('[RMROMC-BUS-U02] an agent of the room that no longer exists is left out', () => {
    const { container } = render(<RoomComponent agents={[sirius]} room={review} />);
    expect(
      Array.from(container.querySelectorAll('div.min-h-11')).map((row) => row.textContent),
    ).toStrictEqual(['SiriusLead', 'callsSirius', 'Siriusreports to']);
  });

  test('[RMROMC-BUS-U03] without mission or links, says so', () => {
    const { container } = render(
      <RoomComponent
        agents={[vega]}

        room={{ ...review, members: ['vega'], lead: 'vega', links: [], brief: '' }}
      />,
    );
    const view = within(container);
    expect(view.getByText('No mission yet.').className).toBe('text-sm text-faint');
    expect(view.getByText('Nobody is wired yet.').tagName).toBe('P');
  });
});
