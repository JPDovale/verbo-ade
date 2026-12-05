import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useDraft } from '../hooks/use-draft.hook';
import { PickerComponent } from './picker.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';

/** O seletor com um rascunho de verdade, nos provedores dados; `seen` recebe o modelo a cada render. */
function Harness({
  providers,
  variant = 'field',
  seen = [],
}: {
  readonly providers: readonly Agent['runtime']['provider'][];
  readonly variant?: 'field' | 'chip';
  readonly seen?: string[];
}) {
  const editor = useDraft([], undefined, providers);
  seen.push(editor.draft.model);
  return <PickerComponent editor={editor} variant={variant} />;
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

describe('PickerComponent', () => {
  test('[AGPICK-BUS-U01] shows the chosen model with the mark of its provider; only the connected providers are groups', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Harness providers={['claude-code']} />);
    await settled();
    const view = within(container);
    const model = view.getByRole('button', { name: 'Model' });
    expect(model.textContent).toBe('Opus 5.5');
    expect(model.querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe('Claude Code');
    fireEvent.click(model);
    expect(view.getByRole('button', { name: 'Claude Code' }).getAttribute('aria-current')).toBe(
      'true',
    );
    expect(view.queryByRole('button', { name: 'Codex' })).toBe(null);
  });

  test('[AGPICK-BUS-U02] choosing a model of another provider hands it to the draft', async () => {
    const seen: string[] = [];
    const { container } = render(<Harness providers={['claude-code', 'codex']} seen={seen} />);
    await settled();
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Model' }));
    fireEvent.click(view.getByRole('button', { name: 'Codex' }));
    fireEvent.click(view.getByRole('button', { name: 'GPT-6 Luna' }));
    expect(seen.at(-1)).toBe('gpt-6-luna');
    expect(view.getByRole('button', { name: 'Model' }).textContent).toBe('GPT-6 Luna');
  });

  test('[AGPICK-BUS-U03] as a chip, the name is small and muted and the list opens above', async () => {
    const { container } = render(<Harness providers={['codex']} variant="chip" />);
    await settled();
    const view = within(container);
    expect(view.getByText('GPT-6.2 Sol').className).toBe('min-w-0 truncate text-xs text-muted');
    fireEvent.click(view.getByRole('button', { name: 'Model' }));
    expect(container.firstElementChild?.children[1]?.className).toBe(
      'absolute z-10 flex w-72 overflow-hidden rounded-xl border border-line bg-canvas bottom-full left-0 mb-1.5',
    );
  });
});
