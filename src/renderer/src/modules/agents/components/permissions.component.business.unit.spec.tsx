import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { useDraft } from '../hooks/use-draft.hook';
import { PermissionsComponent } from './permissions.component';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';

/** O componente com um rascunho de verdade; o botão troca para o modelo dado. */
function Harness({ model }: { readonly model: string }) {
  const editor = useDraft([], () => 0);
  return (
    <>
      <button onClick={() => editor.chooseModel(model)} type="button">
        modelo
      </button>
      <PermissionsComponent editor={editor} />
    </>
  );
}

/** Os títulos das linhas, na ordem. */
function rowsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('section span.text-xs:not(.text-faint)')).map(
    (title) => title.textContent,
  );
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

describe('PermissionsComponent', () => {
  test('[AGPRMC-BUS-U01] on Claude Code: the permission mode, and a rule for each tool', async () => {
    const { container } = render(<Harness model="claude-opus-5-5" />);
    await settled();
    const view = within(container);
    expect(view.getByRole('button', { name: 'Permission mode' }).textContent).toBe('Ask');
    expect(view.getByText('Tools').tagName).toBe('P');
    expect(view.getByRole('button', { name: 'Bash' }).textContent).toBe('Follow the mode');
    expect(rowsOf(container)).toStrictEqual([
      'Permission mode',
      'Read',
      'Glob',
      'Grep',
      'Edit',
      'Write',
      'NotebookEdit',
      'Bash',
      'WebFetch',
      'WebSearch',
      'Agent',
      'TodoWrite',
    ]);
  });

  test('[AGPRMC-BUS-U02] on Codex: approvals, sandbox, network and web search, and no tools', async () => {
    const { container } = render(<Harness model="gpt-6-luna" />);
    await settled();
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'modelo' }));
    expect(rowsOf(container)).toStrictEqual(['Approvals', 'Sandbox', 'Network', 'Web search']);
    expect(view.getByRole('button', { name: 'Sandbox' }).textContent).toBe('Write in the folder');
    expect(view.queryByText('Tools')).toBe(null);
  });

  test('[AGPRMC-BUS-U03] choosing an option keeps it, in the words of the interface', async () => {
    const { container } = render(<Harness model="claude-opus-5-5" />);
    await settled();
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Permission mode' }));
    fireEvent.click(view.getByRole('button', { name: 'Plan only' }));
    fireEvent.click(view.getByRole('button', { name: 'Bash' }));
    fireEvent.click(view.getByRole('button', { name: 'Blocked' }));
    expect(view.getByRole('button', { name: 'Permission mode' }).textContent).toBe('Plan only');
    expect(view.getByRole('button', { name: 'Bash' }).textContent).toBe('Blocked');
  });
});
