import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useDraft } from '../hooks/use-draft.hook';
import { RulesComponent } from './rules.component';

const VEGA: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: '',
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: ['Read'],
    disallowedTools: ['WebFetch'],
  },
  systemPrompt: '',
};

/** As regras das ferramentas, com o rascunho do agente; mostra as liberadas que sairiam. */
function Editing() {
  const editor = useDraft([], () => 0, undefined, VEGA);
  const runtime = editor.agent?.runtime;
  return (
    <>
      <RulesComponent editor={editor} />
      <output>{String(runtime?.allowedTools ?? '')}</output>
    </>
  );
}

beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

describe('RulesComponent', () => {
  test('[AGRULE-BUS-U01] each tool of the harness with its rule in three short choices, as the agent has it', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing />);
    await act(() => Promise.resolve());
    const view = within(container);
    const read = within(view.getByRole('group', { name: 'Read' }));
    expect(read.getByRole('button', { name: 'Allowed' }).getAttribute('aria-pressed')).toBe('true');
    const fetch = within(view.getByRole('group', { name: 'WebFetch' }));
    expect(fetch.getByRole('button', { name: 'Blocked' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    const grep = within(view.getByRole('group', { name: 'Grep' }));
    expect(grep.getByRole('button', { name: 'Mode' }).getAttribute('aria-pressed')).toBe('true');
  });

  test('[AGRULE-BUS-U02] choosing a rule changes the draft', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing />);
    await act(() => Promise.resolve());
    const view = within(container);
    fireEvent.click(
      within(view.getByRole('group', { name: 'Grep' })).getByRole('button', { name: 'Allowed' }),
    );
    expect(view.getByRole('status').textContent).toBe('Read,Grep');
  });
});
