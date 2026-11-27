import { fireEvent, render, within } from '@testing-library/react';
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
  lead: 'sirius',
  members: ['vega', 'sirius'],
  links: [
    { from: 'vega', to: 'sirius', kind: 'call' },
    { from: 'sirius', to: 'vega', kind: 'report' },
  ],
  brief: 'Revisar os PRs.',
};

describe('RoomComponent', () => {
  test('[RMROMC-BUS-U01] shows the name, the mission, the agents with the lead, and each link mascot to mascot', () => {
    const { container } = render(
      <RoomComponent agents={[vega, sirius, altair]} onRemove={() => {}} room={review} />,
    );
    const view = within(container);
    expect(view.getByText('Revisão').className).toBe('text-base font-semibold text-text');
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
  });

  test('[RMROMC-BUS-U02] the delete button asks the room to go', () => {
    const removed: string[] = [];
    const { container } = render(
      <RoomComponent
        agents={[vega, sirius]}
        onRemove={() => removed.push('review')}
        room={review}
      />,
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Delete room' }));
    expect(removed).toStrictEqual(['review']);
  });

  test('[RMROMC-BUS-U03] without mission or links, says so', () => {
    const { container } = render(
      <RoomComponent
        agents={[vega]}
        onRemove={() => {}}
        room={{ ...review, members: ['vega'], lead: 'vega', links: [], brief: '' }}
      />,
    );
    const view = within(container);
    expect(view.getByText('No mission yet.').className).toBe('text-sm text-faint');
    expect(view.getByText('Nobody is wired yet.').tagName).toBe('P');
  });
});
