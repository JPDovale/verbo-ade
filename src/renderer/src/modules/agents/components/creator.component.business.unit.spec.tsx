import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useDraft } from '../hooks/use-draft.hook';
import { CreatorComponent } from './creator.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';

interface HarnessProps {
  readonly first: boolean;
  readonly failure?: AppError;
  readonly saved: Agent[];
  readonly cancelled: string[];
}

/** As contas que o catálogo de MCPs do editor pergunta: nenhuma. */
const answers: Record<string, unknown> = { 'connections:list': ok({ connections: [] }) };

beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve({ ...HARNESSES, ...answers }[channel]),
  );
});

/** A criação com um rascunho de verdade; gravar anota o agente e responde com o erro dado. */
function Harness({ first, failure, saved, cancelled }: HarnessProps) {
  const editor = useDraft([], () => 0);
  return (
    <CreatorComponent
      editor={editor}
      first={first}
      onCancel={() => cancelled.push('cancel')}
      onConnect={() => cancelled.push('connect')}
      onCreate={(agent) => {
        saved.push(agent);
        return Promise.resolve(failure);
      }}
    />
  );
}

/** Os harnesses como os adapters se declaram, que a interface pede ao servidor. */
const HARNESSES: Record<string, unknown> = {
  'connections:harnesses': ok({ harnesses: ScriptedMock.harnesses }),
};

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(() => Promise.resolve());
}

describe('CreatorComponent', () => {
  test('[CREATO-BUS-U01] the first agent: an inviting title, the floating face, the name field over the codename, and no way to cancel', () => {
    const { container } = render(<Harness cancelled={[]} first saved={[]} />);
    const view = within(container);
    expect(view.getByText('Your first agent').tagName).toBe('P');
    expect(view.getByText('Codename: Acamar').tagName).toBe('SPAN');
    expect(container.querySelector('[data-avatar]')?.getAttribute('class')).toBe(
      'relative flex shrink-0 items-center justify-center bg-surface size-36 rounded-4xl ring-1 ring-line-strong text-mascot-red motion-safe:animate-float',
    );
    expect(view.queryByRole('button', { name: 'Cancel' })).toBe(null);
    expect(view.getByRole('button', { name: 'Create agent' }).className).toBe(
      'flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-40 bg-accent text-chrome hover:brightness-110',
    );
  });

  test('[CREATO-BUS-U02] creating hands over the agent as filled in', async () => {
    const saved: Agent[] = [];
    const { container } = render(<Harness cancelled={[]} first saved={saved} />);
    await settled();
    const view = within(container);
    fireEvent.change(view.getByLabelText('Agent name'), { target: { value: 'Revisora' } });
    fireEvent.change(view.getByLabelText('What this agent does'), {
      target: { value: 'Revisa PRs.' },
    });
    fireEvent.click(view.getByRole('button', { name: 'rocket' }));
    fireEvent.click(view.getByRole('button', { name: 'Violet' }));
    fireEvent.click(view.getByRole('button', { name: 'Draw another codename' }));
    fireEvent.click(view.getByRole('button', { name: 'Create agent' }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved).toStrictEqual([
      {
        slug: 'achernar',
        name: 'Revisora',
        description: '',
        codename: 'Achernar',
        avatar: { icon: 'rocket', color: 'violet' },
        runtime: {
          provider: 'claude-code',
          model: 'claude-opus-5-5',
          effort: 'high',
          permissionMode: 'default',
          allowedTools: [],
          disallowedTools: [],
        },
        systemPrompt: 'Revisa PRs.',
      },
    ]);
  });

  test('[CREATO-BUS-U03] a refused save shows why, on the screen', async () => {
    const { container } = render(
      <Harness
        cancelled={[]}
        failure={{ code: 'invalid-agent', message: 'Disco cheio.' }}
        first
        saved={[]}
      />,
    );
    await settled();
    const view = within(container);
    fireEvent.change(view.getByLabelText('Agent name'), { target: { value: 'Revisora' } });
    fireEvent.click(view.getByRole('button', { name: 'Create agent' }));
    expect((await view.findByText('Disco cheio.')).className).toBe('text-xs text-danger');
  });

  test('[CREATO-BUS-U04] another agent: the plain title and a Cancel in the app button style', () => {
    const cancelled: string[] = [];
    const { container } = render(<Harness cancelled={cancelled} first={false} saved={[]} />);
    const view = within(container);
    expect(view.getByText('New agent').tagName).toBe('P');
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(cancelled).toStrictEqual(['cancel']);
  });
});
