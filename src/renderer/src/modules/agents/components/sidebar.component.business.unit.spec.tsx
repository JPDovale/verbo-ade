import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { SidebarComponent } from './sidebar.component';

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
  test('[SIDEBA-BUS-U01] two sections, Agents and Rooms, each with its + and its items; a room shows the mascots of its agents', () => {
    const { container } = render(
      <SidebarComponent
        collapsed={false}
        agents={[vega, sirius]}
        draft={undefined}
        onNewAgent={NOTHING}
        onNewRoom={NOTHING}
        onOpen={NOTHING}
        opened={[]}
        plan={undefined}
        rooms={[review]}
      />,
    );
    const view = within(container);
    expect(sectionsOf(container)).toStrictEqual(['AgentsRevisoraVegaSiriusSirius', 'RoomsRevisão']);
    expect(view.getByRole('button', { name: 'New agent' }).tagName).toBe('BUTTON');
    expect(view.getByRole('button', { name: 'New room' }).tagName).toBe('BUTTON');
    expect(
      Array.from(
        view.getByRole('button', { name: 'Revisão' }).querySelectorAll('[data-mascot]'),
      ).map((mascot) => mascot.getAttribute('data-mascot')),
    ).toStrictEqual(['hexa', 'sun']);
  });

  test('[SIDEBA-BUS-U02] opens an agent or a room on press, and marks the open one', () => {
    const opened: { readonly kind: string; readonly slug: string }[] = [];
    const { container } = render(
      <SidebarComponent
        collapsed={false}
        agents={[vega, sirius]}
        draft={undefined}
        onNewAgent={NOTHING}
        onNewRoom={NOTHING}
        onOpen={(item) => opened.push(item)}
        opened={[{ kind: 'welcome' }, { kind: 'room', slug: 'review' }]}
        plan={undefined}
        rooms={[review]}
      />,
    );
    const view = within(container);
    expect(view.getByRole('button', { name: 'Revisão' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(view.getByRole('button', { name: 'Sirius Sirius' }));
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
        collapsed={false}
        agents={[vega]}
        draft={{
          codename: 'Acamar',
          name: '',
          shape: 'classic',
          color: 'red',
          prompt: '',
          model: 'claude-opus-5-5',
          effort: 'high',
          mcp: [],
        }}
        onNewAgent={() => asked.push('agent')}
        onNewRoom={() => asked.push('room')}
        onOpen={NOTHING}
        opened={[]}
        plan={{ name: 'Triagem', brief: '', lead: 'vega', members: ['vega'], links: [] }}
        rooms={[review]}
      />,
    );
    const view = within(container);
    expect(sectionsOf(container)).toStrictEqual([
      'AgentsNew agentAcamarRevisoraVega',
      'RoomsTriagemnewRevisão',
    ]);
    fireEvent.click(view.getByRole('button', { name: 'New agent' }));
    fireEvent.click(view.getByRole('button', { name: 'New room' }));
    expect(asked).toStrictEqual(['agent', 'room']);
  });

  test('[SIDEBA-BUS-U04] a pending agent says to choose its account in place of its codename', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <SidebarComponent
        collapsed={false}
        agents={[vega, sirius]}
        draft={undefined}
        onNewAgent={NOTHING}
        onNewRoom={NOTHING}
        onOpen={NOTHING}
        opened={[]}
        pending={['vega']}
        plan={undefined}
        rooms={[review]}
      />,
    );
    expect(sectionsOf(container)).toStrictEqual([
      'AgentsRevisoraPending: choose the accountSiriusSirius',
      'RoomsRevisão',
    ]);
  });
});
