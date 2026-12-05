import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { useDraft } from '../hooks/use-draft.hook';
import { ModelComponent } from './model.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';

/** O componente com um rascunho de verdade, com os provedores dados conectados. */
function Harness({
  providers = ['claude-code', 'codex'],
  connected = [],
}: {
  readonly providers?: readonly ('claude-code' | 'codex')[];
  readonly connected?: string[];
}) {
  const editor = useDraft([], () => 0, providers);
  return <ModelComponent editor={editor} onConnect={() => connected.push('connect')} />;
}

/** O servidor responde os harnesses como os adapters se declaram. */
beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, (channel) =>
    Promise.resolve(
      channel === 'connections:harnesses' ? ok({ harnesses: ScriptedMock.harnesses }) : undefined,
    ),
  );
});

/** Os harnesses chegam do servidor (uma volta da fila de tarefas). */
async function settled(): Promise<void> {
  await act(
    () =>
      new Promise((resolve) => {
        setTimeout(resolve, 0);
      }),
  );
}

describe('ModelComponent', () => {
  test('[MODEL-BUS-U01] two rows with the app dropdowns: Opus 5.5 and the high effort', async () => {
    const { container } = render(<Harness />);
    await settled();
    const view = within(container);
    expect(view.getByRole('button', { name: 'Model' }).textContent).toBe('Opus 5.5');
    expect(view.getByRole('button', { name: 'Effort' }).textContent).toBe('High');
    expect(view.getByText('Who does the thinking.').tagName).toBe('SPAN');
    expect(view.getByText('How much it thinks before acting.').tagName).toBe('SPAN');
  });

  test('[MODEL-BUS-U02] the model picker shows the providers on the left and the models of the open one', async () => {
    const { container } = render(<Harness />);
    await settled();
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Model' }));
    expect(view.getByRole('button', { name: 'Claude Code' }).getAttribute('aria-current')).toBe(
      'true',
    );
    expect(view.getByRole('button', { name: 'Codex' }).getAttribute('aria-current')).toBe(null);
    expect(
      view.getAllByRole('button', { pressed: false }).map((button) => button.textContent),
    ).toStrictEqual(['Fable 5.2', 'Sonnet 5.5', 'Haiku 5.5']);
    fireEvent.click(view.getByRole('button', { name: 'Codex' }));
    fireEvent.click(view.getByRole('button', { name: 'GPT-6.2 Sol' }));
    expect(view.getByRole('button', { name: 'Model' }).textContent).toBe('GPT-6.2 Sol');
  });

  test('[MODEL-BUS-U03] the effort list follows the model, and the choice sticks', async () => {
    const { container } = render(<Harness />);
    await settled();
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Effort' }));
    expect(view.queryByRole('button', { name: 'Minimal' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Extra high' }));
    expect(view.getByRole('button', { name: 'Effort' }).textContent).toBe('Extra high');
    fireEvent.click(view.getByRole('button', { name: 'Model' }));
    fireEvent.click(view.getByRole('button', { name: 'Codex' }));
    fireEvent.click(view.getByRole('button', { name: 'GPT-6 Luna' }));
    fireEvent.click(view.getByRole('button', { name: 'Effort' }));
    expect(view.getByRole('button', { name: 'Minimal' }).textContent).toBe('Minimal');
  });

  test('[MODEL-BUS-U04] only the providers with a connected account show, and their models', async () => {
    const { container } = render(<Harness providers={['codex']} />);
    await settled();
    const view = within(container);
    expect(view.getByRole('button', { name: 'Model' }).textContent).toBe('GPT-6.2 Sol');
    fireEvent.click(view.getByRole('button', { name: 'Model' }));
    expect(view.queryByRole('button', { name: 'Claude Code' })).toBe(null);
    expect(view.getByRole('button', { name: 'Codex' }).getAttribute('aria-current')).toBe('true');
  });

  test('[MODEL-BUS-U05] with no account, the only item takes to the connections', async () => {
    const connected: string[] = [];
    const { container } = render(<Harness connected={connected} providers={[]} />);
    await settled();
    const view = within(container);
    expect(view.getByRole('button', { name: 'Model' }).textContent).toBe('No account connected');
    fireEvent.click(view.getByRole('button', { name: 'Model' }));
    fireEvent.click(view.getByRole('button', { name: 'Connect a provider' }));
    expect(connected).toStrictEqual(['connect']);
  });
});
