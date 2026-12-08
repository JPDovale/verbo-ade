import { act, fireEvent, render, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import type { Agent } from '../../../../../shared/schemas/agent.schema';
import { useDraft } from '../hooks/use-draft.hook';
import { IdentityComponent } from './identity.component';

const VEGA: Agent = {
  slug: 'vega',
  name: 'Revisora',
  description: 'Revisa diffs.',
  codename: 'Vega',
  avatar: { icon: 'eye', color: 'cyan' },
  runtime: {
    provider: 'claude-code',
    model: 'claude-opus-5-5',
    effort: 'high',
    permissionMode: 'default',
    allowedTools: [],
    disallowedTools: [],
  },
  systemPrompt: '',
};

/** A identidade do agente, com o rascunho dele; mostra o agente que sairia do rascunho. */
function Editing() {
  const editor = useDraft([], () => 0, undefined, VEGA);
  return (
    <>
      <IdentityComponent editor={editor} seed={VEGA.slug} />
      <output>{`${editor.agent?.name ?? ''}|${editor.agent?.description ?? ''}`}</output>
    </>
  );
}

beforeEach(() => {
  window.verbo = bridgeOf(verboContracts, ScriptedMock.answering());
});

describe('IdentityComponent', () => {
  test('[AGIDEN-BUS-U01] the name, large, and the description of the agent, which change the draft', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing />);
    await act(() => Promise.resolve());
    const view = within(container);
    expect(view.getByDisplayValue('Revisora')).toBe(view.getByLabelText('Name'));
    expect(
      view.getByLabelText('Name').className.endsWith('h-10 rounded-lg text-xl font-medium'),
    ).toBe(true);
    const description = 'Description — shows on the gallery card and to whoever delegates';
    fireEvent.change(view.getByLabelText(description), { target: { value: 'Outra linha' } });
    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'Chefe' } });
    expect(view.getByRole('status').textContent).toBe('Chefe|Outra linha');
  });

  test('[AGIDEN-BUS-U02] pressing the face opens, below, the search, the icons and the colours; a choice changes the draft, and Done closes it', async () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing />);
    await act(() => Promise.resolve());
    const view = within(container);
    expect(view.queryByRole('searchbox')).toBeNull();
    const face = view.getByRole('button', { name: 'Change icon and colour' });
    fireEvent.click(face);
    expect(face.getAttribute('aria-expanded')).toBe('true');
    expect(view.getByRole('searchbox', { name: 'Search the Lucide icons' }).tagName).toBe('INPUT');
    fireEvent.click(view.getByRole('button', { name: 'rocket' }));
    fireEvent.click(view.getByRole('button', { name: 'Pink' }));
    expect(face.querySelector('[data-avatar]')?.getAttribute('data-avatar')).toBe('rocket');
    expect(view.getByRole('button', { name: 'Pink' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(view.getByRole('button', { name: 'Done' }));
    expect(view.queryByRole('searchbox')).toBeNull();
  });
});
