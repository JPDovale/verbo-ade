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
  test('[PROMPT-BUS-U01] the title with how many lines, and the text right in the field, with nothing to switch', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing initial={'# Revisora\n\n- bugs primeiro'} />);
    const view = within(container);
    expect(view.getByText('Prompt').tagName).toBe('SPAN');
    expect(view.getByText('3 lines · Markdown').tagName).toBe('SPAN');
    expect(view.getByDisplayValue('# Revisora - bugs primeiro')).toBe(
      view.getByRole('textbox', { name: 'What this agent does' }),
    );
    expect(view.queryByRole('heading')).toBeNull();
    expect(view.queryByRole('button')).toBeNull();
  });

  test('[PROMPT-BUS-U02] the field fills the height left, in a monospaced font, and the count follows what is typed', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing initial="# Revisora" />);
    const view = within(container);
    const field = view.getByRole('textbox', { name: 'What this agent does' });
    expect(
      field.className.endsWith(
        'min-h-96 flex-1 resize-none rounded-xl border border-line bg-chrome p-4 font-mono text-sm leading-relaxed focus:border-accent',
      ),
    ).toBe(true);
    fireEvent.change(field, { target: { value: '## Outra\n\nmais' } });
    expect(view.getByText('3 lines · Markdown').tagName).toBe('SPAN');
  });

  test('[PROMPT-BUS-U03] an empty prompt has no lines, and the field says what to write', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing initial="" />);
    const view = within(container);
    expect(view.getByText('0 lines · Markdown').tagName).toBe('SPAN');
    expect(
      view.getByPlaceholderText('Describe its role, how it works and what it should never do.'),
    ).toBe(view.getByRole('textbox', { name: 'What this agent does' }));
  });
});
