import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import type { Room } from '../../../../../shared/schemas/room.schema';
import { usePlan } from '../hooks/use-plan.hook';
import { EditorComponent } from './editor.component';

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
const review: Room = {
  slug: 'revisao',
  name: 'Revisão',
  description: '',
  lead: 'vega',
  members: ['vega'],
  links: [],
  brief: '',
};

interface HarnessProps {
  readonly first: boolean;
  readonly failure?: AppError;
  readonly saved: Room[];
  readonly cancelled: string[];
}

/** O editor com um rascunho de verdade (com a sala Revisão já existente); gravar anota a sala. */
function Harness({ first, failure, saved, cancelled }: HarnessProps) {
  const editor = usePlan([review]);
  return (
    <EditorComponent
      agents={[vega, sirius]}
      editor={editor}
      first={first}
      onCancel={() => cancelled.push('cancel')}
      onCreate={(room) => {
        saved.push(room);
        return Promise.resolve(failure);
      }}
    />
  );
}

describe('EditorComponent', () => {
  test('[RMEDTC-BUS-U01] the first room: an inviting title, and no way to cancel; Create waits for a name and an agent', () => {
    const { container } = render(<Harness cancelled={[]} first saved={[]} />);
    const view = within(container);
    expect(view.getByText('Your first room').tagName).toBe('P');
    expect(view.queryByRole('button', { name: 'Cancel' })).toBe(null);
    expect(view.getByRole('button', { name: 'Create room' }).hasAttribute('disabled')).toBe(true);
  });

  test('[RMEDTC-BUS-U02] creating hands over the room as filled in', async () => {
    const saved: Room[] = [];
    const { container } = render(<Harness cancelled={[]} first saved={saved} />);
    const view = within(container);
    fireEvent.change(view.getByLabelText('Room name'), { target: { value: 'Triagem' } });
    fireEvent.change(view.getByLabelText('Mission'), { target: { value: 'Triar issues.' } });
    view.getAllByRole('button', { name: 'Add' }).forEach((button) => fireEvent.click(button));
    fireEvent.click(view.getByRole('button', { name: 'Sirius reports to Revisora' }));
    fireEvent.click(view.getByRole('button', { name: 'Create room' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved).toStrictEqual([
      {
        slug: 'triagem',
        name: 'Triagem',
        description: '',
        lead: 'vega',
        members: ['vega', 'sirius'],
        links: [{ from: 'sirius', to: 'vega', kind: 'report' }],
        brief: 'Triar issues.',
      },
    ]);
  });

  test('[RMEDTC-BUS-U03] a name already in use is called out, and a refused save shows why', async () => {
    const { container } = render(
      <Harness
        cancelled={[]}
        failure={{ code: 'invalid-room', message: 'o agente sirius não existe.' }}
        first
        saved={[]}
      />,
    );
    const view = within(container);
    fireEvent.change(view.getByLabelText('Room name'), { target: { value: 'Revisão' } });
    expect(view.getByText('There is already a room with this name.').className).toBe(
      'text-xs text-danger',
    );
    fireEvent.change(view.getByLabelText('Room name'), { target: { value: 'Outra' } });
    fireEvent.click(view.getAllByRole('button', { name: 'Add' })[0] ?? container);
    fireEvent.click(view.getByRole('button', { name: 'Create room' }));
    expect((await view.findByText('o agente sirius não existe.')).className).toBe(
      'text-xs text-danger',
    );
  });

  test('[RMEDTC-BUS-U04] another room: the plain title and a Cancel', () => {
    const cancelled: string[] = [];
    const { container } = render(<Harness cancelled={cancelled} first={false} saved={[]} />);
    const view = within(container);
    expect(view.getByText('New room').tagName).toBe('P');
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(cancelled).toStrictEqual(['cancel']);
  });
});
