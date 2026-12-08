import { fireEvent, render, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, test } from 'vitest';
import { PromptComponent } from './prompt.component';

/** O prompt com o texto guardado aqui, como a edição do agente guardaria. */
function Editing({ initial }: { readonly initial: string }) {
  const [prompt, setPrompt] = useState(initial);
  return <PromptComponent onChange={setPrompt} value={prompt} />;
}

describe('PromptComponent', () => {
  test('[PROMPT-BUS-U01] opens read, with the Markdown formatted and how many lines it has', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing initial={'# Revisora\n\n- bugs primeiro'} />);
    const view = within(container);
    expect(view.getByRole('heading', { name: 'Revisora' }).tagName).toBe('H1');
    expect(view.getByRole('listitem').textContent).toBe('bugs primeiro');
    expect(view.getByText('3 lines · Markdown').tagName).toBe('SPAN');
    expect(view.getByRole('button', { name: 'Read' }).getAttribute('aria-pressed')).toBe('true');
    expect(view.queryByRole('textbox')).toBeNull();
  });

  test('[PROMPT-BUS-U02] editing, the text in a field beside the preview, which follows what is typed', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing initial="# Revisora" />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Edit' }));
    const field = view.getByRole('textbox', { name: 'What this agent does' });
    fireEvent.change(field, { target: { value: '## Outra' } });
    expect(view.getByRole('heading', { name: 'Outra' }).tagName).toBe('H2');
    expect(view.getByText('Preview').tagName).toBe('P');
  });

  test('[PROMPT-BUS-U03] an empty prompt says so', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing initial="" />);
    expect(within(container).getByText('No prompt yet.').tagName).toBe('P');
    expect(within(container).getByText('0 lines · Markdown').tagName).toBe('SPAN');
  });
});
