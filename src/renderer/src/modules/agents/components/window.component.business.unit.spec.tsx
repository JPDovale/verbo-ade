import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { usePlan } from '../../rooms/hooks/use-plan.hook';
import { useDraft } from '../hooks/use-draft.hook';
import type { Context } from '../hooks/use-tiles.hook';
import { WindowComponent } from './window.component';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';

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
  links: [],
  brief: 'Revisar.',
};

interface HarnessProps {
  readonly failure?: AppError;
  readonly context: Context;
  readonly agents: readonly Agent[];
  readonly asked: string[];
  readonly project?: string;
}

/** A janela com rascunhos de verdade; cada pedido à seção fica anotado em `asked`. */
function Harness({ failure, context, agents, asked, project }: HarnessProps) {
  const editor = useDraft(agents, () => 0);
  const plan = usePlan([review]);
  return (
    <WindowComponent
      actions={{
        show: (shown) => asked.push(`show:${shown.kind}`),
        close: () => asked.push('close'),
        newAgent: () => asked.push('new-agent'),
        createAgent: (agent) => {
          asked.push(`create:${agent.slug}`);
          return Promise.resolve(failure);
        },
        createRoom: (room) => {
          asked.push(`create:${room.slug}`);
          return Promise.resolve(failure);
        },
        removeRoom: (slug) => asked.push(`remove:${slug}`),
        toggleMaximize: () => asked.push('maximize'),
        connect: () => asked.push('connect'),
      }}
      agents={agents}
      context={context}
      editor={editor}
      plan={plan}
      project={project}
      rooms={[review]}
    />
  );
}

describe('WindowComponent', () => {
  test('[WIND0-BUS-U01] the welcome sits in the middle, and its button starts an agent in this window', () => {
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'welcome' }} />,
    );
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('Verbo ADE');
    expect(container.querySelector('main > div > div')?.className).toBe(
      'flex flex-1 flex-col items-center justify-center gap-5 py-5 motion-safe:animate-enter',
    );
    fireEvent.click(view.getByRole('button', { name: 'Create a new agent' }));
    expect(asked).toStrictEqual(['new-agent']);
  });

  test('[WIND0-BUS-U02] an agent shows its badge in the header, with the small buttons to maximize and close', () => {
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'agent', slug: 'vega' }} />,
    );
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('RevisoraVega');
    fireEvent.click(view.getByRole('button', { name: 'Maximize' }));
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(asked).toStrictEqual(['maximize', 'close']);
  });

  test('[WIND0-BUS-U03] a room shows the mascots of its agents and its name, and can be deleted', () => {
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega, sirius]} asked={asked} context={{ kind: 'room', slug: 'review' }} />,
    );
    const view = within(container);
    expect(view.getByRole('banner').querySelectorAll('[data-mascot]')).toHaveLength(2);
    expect(view.getByRole('banner').textContent).toBe('Revisão');
    fireEvent.click(view.getByRole('button', { name: 'Delete room' }));
    expect(asked).toStrictEqual(['remove:review']);
  });

  test('[WIND0-BUS-U04] creating an agent, the created one replaces the creation in the window', async () => {
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[vega]} asked={asked} context={{ kind: 'new-agent' }} />,
    );
    const view = within(container);
    expect(view.getByRole('banner').textContent).toBe('New agentAcamar');
    fireEvent.change(view.getByLabelText('Agent name'), { target: { value: 'Revisora' } });
    fireEvent.click(view.getByRole('button', { name: 'Create agent' }));
    await waitFor(() => expect(asked).toStrictEqual(['create:acamar', 'show:agent']));
  });

  test('[WIND0-BUS-U05] a new room without any agent is an error, with the way to create one', () => {
    const asked: string[] = [];
    const { container } = render(
      <Harness agents={[]} asked={asked} context={{ kind: 'new-room' }} />,
    );
    const view = within(container);
    expect(view.getByText('A room needs at least one agent. Create one first.').className).toBe(
      'text-sm text-danger',
    );
    fireEvent.click(view.getByRole('button', { name: 'Create a new agent' }));
    expect(asked).toStrictEqual(['new-agent']);
  });

  test('[WIND0-BUS-U06] a new room with agents is the room editor', () => {
    const { container } = render(
      <Harness agents={[vega]} asked={[]} context={{ kind: 'new-room' }} />,
    );
    const view = within(container);
    expect(view.getByText('New room', { selector: 'p' }).tagName).toBe('P');
    expect(view.getByLabelText('Room name').tagName).toBe('INPUT');
  });

  test('[WIND0-BUS-U07] an agent of a project shows how it runs for the person, under its runtime', async () => {
    const answers: Record<string, unknown> = {
      'projects:mine': ok({ person: 'ana', runtimes: {} }),
      'connections:list': ok({ connections: [] }),
    };
    window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
    const { container } = render(
      <Harness
        agents={[vega]}
        asked={[]}
        context={{ kind: 'agent', slug: 'vega' }}
        project="/home/ana/loja"
      />,
    );
    expect(await within(container).findByText('How you run it')).toBeInstanceOf(HTMLElement);
  });
});
