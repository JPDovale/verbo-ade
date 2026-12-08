import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { MarkComponent } from './mark.component';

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

describe('MarkComponent', () => {
  test('[MARK-BUS-U01] gathers the mini faces of the agents of the room in a small square, in their order', () => {
    const { container } = render(<MarkComponent agents={[vega, sirius]} />);
    expect(container.firstElementChild?.className).toBe('relative size-9 shrink-0');
    expect(
      Array.from(container.querySelectorAll('[data-avatar]')).map((avatar) =>
        avatar.getAttribute('data-avatar'),
      ),
    ).toStrictEqual(['hexagon', 'sun-medium']);
  });

  test('[MARK-BUS-U02] four fit; with more, three show and the corner counts the rest', () => {
    const four = render(
      <MarkComponent agents={[vega, sirius, altair, { ...vega, slug: 'rigel' }]} />,
    );
    expect(four.container.querySelectorAll('[data-avatar]')).toHaveLength(4);
    const six = render(
      <MarkComponent
        agents={[
          vega,
          sirius,
          altair,
          { ...vega, slug: 'rigel' },
          { ...vega, slug: 'deneb' },
          { ...vega, slug: 'mira' },
        ]}
      />,
    );
    expect(six.container.querySelectorAll('[data-avatar]')).toHaveLength(3);
    expect(six.container.textContent).toBe('+3');
  });

  test('[MARK-BUS-U03] without agents, a door', () => {
    const { container } = render(<MarkComponent agents={[]} />);
    expect(container.querySelector('svg')?.getAttribute('data-icon')).toBe('rooms');
  });
});
