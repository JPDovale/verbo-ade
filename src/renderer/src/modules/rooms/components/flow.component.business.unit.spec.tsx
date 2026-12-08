import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { usePlan } from '../hooks/use-plan.hook';
import { FlowComponent } from './flow.component';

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
      <FlowComponent agents={agents} editor={editor} />
    </>
  );
}

describe('FlowComponent', () => {
  test('[RMFLWC-BUS-U01] needs two agents in the room before wiring', () => {
    const { container } = render(<Harness agents={[vega, sirius]} />);
    const view = within(container);
    expect(view.getByText('Add two agents or more to wire the flow.').tagName).toBe('P');
    fireEvent.click(view.getByRole('button', { name: 'entra vega' }));
    expect(view.getByText('Add two agents or more to wire the flow.').tagName).toBe('P');
  });

  test('[RMFLWC-BUS-U02] one row per member, with who it calls and to whom it reports', () => {
    const { container } = render(<Harness agents={[vega, sirius, altair]} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'entra vega' }));
    fireEvent.click(view.getByRole('button', { name: 'entra sirius' }));
    expect(
      view
        .getAllByRole('button', { pressed: false })
        .map((button) => button.getAttribute('aria-label')),
    ).toStrictEqual([
      'Revisora calls Sirius',
      'Revisora reports to Sirius',
      'Sirius calls Revisora',
      'Sirius reports to Revisora',
    ]);
  });

  test('[RMFLWC-BUS-U03] a face press wires the link, another unwires it', () => {
    const { container } = render(<Harness agents={[vega, sirius]} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'entra vega' }));
    fireEvent.click(view.getByRole('button', { name: 'entra sirius' }));
    const link = view.getByRole('button', { name: 'Sirius reports to Revisora' });
    fireEvent.click(link);
    expect(link.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(link);
    expect(link.getAttribute('aria-pressed')).toBe('false');
  });
});
