import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { SidebarComponent, type Opened } from './sidebar.component';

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

const NOTHING = (): void => undefined;

/** As seções da barra: o texto de cada uma. */
function sectionsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('section')).map((section) => section.textContent);
}

describe('SidebarComponent', () => {
  test('[SIDEBA-BUS-U01] two sections, Agents and Rooms, each with its + and its items', () => {
    const { container } = render(
      <SidebarComponent
        agents={[vega, sirius]}
        draft={undefined}
        onNewAgent={NOTHING}
        onNewRoom={NOTHING}
        onOpen={NOTHING}
        opened={undefined}
        plan={undefined}
        rooms={[review]}
      />,
    );
    const view = within(container);
    expect(sectionsOf(container)).toStrictEqual(['AgentsRevisoraVegaSirius', 'RoomsRevisão']);
    expect(view.getByRole('button', { name: 'New agent' }).tagName).toBe('BUTTON');
    expect(view.getByRole('button', { name: 'New room' }).tagName).toBe('BUTTON');
  });

  test('[SIDEBA-BUS-U02] opens an agent or a room on press, and marks the open one', () => {
    const opened: Opened[] = [];
    const { container } = render(
      <SidebarComponent
        agents={[vega, sirius]}
        draft={undefined}
        onNewAgent={NOTHING}
        onNewRoom={NOTHING}
        onOpen={(item) => opened.push(item)}
        opened={{ kind: 'room', slug: 'review' }}
        plan={undefined}
        rooms={[review]}
      />,
    );
    const view = within(container);
    expect(view.getByRole('button', { name: 'Revisão' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(view.getByRole('button', { name: 'Sirius' }));
    fireEvent.click(view.getByRole('button', { name: 'Revisão' }));
    expect(opened).toStrictEqual([
      { kind: 'agent', slug: 'sirius' },
      { kind: 'room', slug: 'review' },
    ]);
  });

  test('[SIDEBA-BUS-U03] while creating, the drafts sit on top of their sections; the + asks for a new one', () => {
    const asked: string[] = [];
    const { container } = render(
      <SidebarComponent
        agents={[vega]}
        draft={{
          codename: 'Acamar',
          name: '',
          shape: 'classic',
          color: 'red',
          prompt: '',
          model: 'claude-opus-5-5',
          effort: 'high',
        }}
        onNewAgent={() => asked.push('agent')}
        onNewRoom={() => asked.push('room')}
        onOpen={NOTHING}
        opened={undefined}
        plan="Triagem"
        rooms={[review]}
      />,
    );
    const view = within(container);
    expect(sectionsOf(container)).toStrictEqual([
      'AgentsAcamarnewRevisoraVega',
      'RoomsTriagemnewRevisão',
    ]);
    fireEvent.click(view.getByRole('button', { name: 'New agent' }));
    fireEvent.click(view.getByRole('button', { name: 'New room' }));
    expect(asked).toStrictEqual(['agent', 'room']);
  });
});
