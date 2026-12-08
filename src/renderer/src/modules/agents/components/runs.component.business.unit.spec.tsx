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
}: {
  readonly providers?: readonly string[];
  readonly onConnect?: () => void;
}) {
  const editor = useDraft([], () => 0, providers, VEGA);
  return (
    <>
      <RunsComponent editor={editor} onConnect={onConnect} />
      <output>{editor.agent?.runtime.effort ?? ''}</output>
    </>
  );
}

beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

describe('RunsComponent', () => {
  test('[AGRUNS-BUS-U01] the model across the column and the effort side by side, which changes the draft', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing />);
    await act(() => Promise.resolve());
    const view = within(container);
    expect(view.getByText('How it runs').tagName).toBe('P');
    expect(view.getByRole('button', { name: 'Model' }).className.includes('w-full')).toBe(true);
    expect(view.getByText('Opus 5.5').tagName).toBe('SPAN');
    const effort = within(view.getByRole('group', { name: 'Effort' }));
    expect(effort.getByRole('button', { name: 'High' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(effort.getByRole('button', { name: 'Max' }));
    expect(view.getByRole('status').textContent).toBe('max');
  });

  test('[AGRUNS-BUS-U02] the permissions in one sentence, which Adjust opens to choose one by one', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing />);
    await act(() => Promise.resolve());
    const view = within(container);
    expect(
      view.getByText(
        'Permissions: Permission mode: Accept edits · Always allowed: Read, Grep · Blocked: WebFetch',
      ).tagName,
    ).toBe('P');
    expect(view.queryByText('Permission mode')).toBeNull();
    fireEvent.click(view.getByRole('button', { name: 'Adjust' }));
    expect(view.getByText('Permission mode').tagName).toBe('SPAN');
    fireEvent.click(view.getByRole('button', { name: 'Done' }));
    expect(view.queryByText('Permission mode')).toBeNull();
  });

  test('[AGRUNS-BUS-U03] without a connected account, says so and leads to the connections', async () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const { container } = render(
      <Editing onConnect={() => asked.push('connect')} providers={[]} />,
    );
    await act(() => Promise.resolve());
    const view = within(container);
    expect(view.getByText('No account connected').tagName).toBe('SPAN');
    fireEvent.click(view.getByRole('button', { name: 'Connect a provider' }));
    expect(asked).toStrictEqual(['connect']);
    expect(view.queryByRole('group', { name: 'Effort' })).toBeNull();
  });
});
