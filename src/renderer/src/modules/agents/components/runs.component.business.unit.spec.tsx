import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useDraft } from '../hooks/use-draft.hook';
import { RunsComponent } from './runs.component';

const VEGA: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'acceptEdits',
    allowedTools: ['Read', 'Grep'],
    disallowedTools: ['WebFetch'],
  },
  systemPrompt: '',
};

/** Como o agente roda, com o rascunho dele; mostra o esforço que sairia. */
function Editing({
  providers,
  onConnect = () => {},
  onRules = () => {},
}: {
  readonly providers?: readonly string[];
  readonly onConnect?: () => void;
  readonly onRules?: () => void;
}) {
  const editor = useDraft([], () => 0, providers, VEGA);
  return (
    <>
      <RunsComponent accounts={undefined} editor={editor} onConnect={onConnect} onRules={onRules} />
      <output>{editor.agent?.runtime.effort ?? ''}</output>
    </>
  );
}

beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

describe('RunsComponent', () => {
  test('[AGRUNS-BUS-U01] the model and the effort as small pickers, as in the box of a chat; choosing the effort changes the draft', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing />);
    await act(() => Promise.resolve());
    const view = within(container);
    expect(view.getByRole('button', { name: 'Model' }).textContent).toBe('Opus 5.5');
    const effort = view.getByRole('button', { name: 'Effort' });
    expect(effort.textContent).toBe('High');
    fireEvent.click(effort);
    fireEvent.click(view.getByRole('button', { name: 'Max' }));
    expect(view.getByRole('status').textContent).toBe('max');
  });

  test('[AGRUNS-BUS-U02] each permission of the harness as a small picker, and the button that opens the rule of each tool', async () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const { container } = render(<Editing onRules={() => asked.push('rules')} />);
    await act(() => Promise.resolve());
    const view = within(container);
    expect(view.getByRole('button', { name: 'Permission mode' }).textContent).toBe('Accept edits');
    expect(view.queryByText(/Always allowed/)).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Tools' }));
    expect(asked).toStrictEqual(['rules']);
  });

  test('[AGRUNS-BUS-U03] without a connected account, only the way to the connections', async () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const { container } = render(
      <Editing onConnect={() => asked.push('connect')} providers={[]} />,
    );
    await act(() => Promise.resolve());
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Connect a provider' }));
    expect(asked).toStrictEqual(['connect']);
    expect(view.queryByRole('button', { name: 'Effort' })).toBeNull();
  });
});
