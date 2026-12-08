import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { usePlan } from '../hooks/use-plan.hook';
import { MembersComponent } from './members.component';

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
/** O componente com um rascunho de sala de verdade, montado pelos botões de fora. */
function Harness({ agents }: { readonly agents: readonly Agent[] }) {
  const editor = usePlan([]);
  return (
    <>
      {agents.map((agent) => (
        <button key={agent.slug} onClick={() => editor.toggleMember(agent.slug)} type="button">
          {`entra ${agent.slug}`}
        </button>
      ))}
      <MembersComponent agents={agents} editor={editor} />
    </>
  );
}

describe('MembersComponent', () => {
  test('[RMMBSC-BUS-U01] lists every agent with Add, in the primary button style', () => {
    const { container } = render(<Harness agents={[vega, sirius]} />);
    const view = within(container);
    expect(view.getAllByRole('button', { name: 'Add' })).toHaveLength(2);
    expect(view.getAllByRole('button', { name: 'Add' })[0]?.className).toBe(
      'flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-40 bg-accent text-chrome hover:brightness-110',
    );
  });

  test('[RMMBSC-BUS-U02] the first agent added leads; the others can be made lead', () => {
    const { container } = render(<Harness agents={[vega, sirius]} />);
    const view = within(container);
    fireEvent.click(view.getAllByRole('button', { name: 'Add' })[0] ?? container);
    fireEvent.click(view.getByRole('button', { name: 'Add' }));
    expect(view.getByText('Lead').tagName).toBe('SPAN');
    expect(view.getAllByRole('button', { name: 'Take out' })).toHaveLength(2);
    fireEvent.click(view.getByRole('button', { name: 'Make lead' }));
    expect(view.getByText('Lead').closest('div.min-h-11')?.textContent).toBe('SiriusLeadTake out');
  });

  test('[RMMBSC-BUS-U03] without agents, asks to create them first', () => {
    const { container } = render(<Harness agents={[]} />);
    expect(
      within(container).getByText('Create agents before putting a room together.').tagName,
    ).toBe('P');
  });
});
