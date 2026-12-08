import { fireEvent, render, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, test } from 'vitest';
import { PromptComponent } from './prompt.component';

/** O prompt com o texto guardado aqui, como a edição do agente guardaria. */
function Editing({ initial }: { readonly initial: string }) {
  const [prompt, setPrompt] = useState(initial);
  return (
    <PromptComponent
      above={<p>regras</p>}
      below={<p>aviso</p>}
      controls={<span>Opus 5.5</span>}
      onChange={setPrompt}
      value={prompt}
    />
  );
}

describe('PromptComponent', () => {
  test('[PROMPT-BUS-U01] the title with how many lines; in a box like the one of a chat, the text right in the field and the line of how it runs below it', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing initial={'# Revisora\n\n- bugs primeiro'} />);
    const view = within(container);
    expect(view.getByText('Prompt').tagName).toBe('SPAN');
    expect(view.getByText('3 lines · Markdown').tagName).toBe('SPAN');
    expect(view.getByDisplayValue('# Revisora - bugs primeiro')).toBe(
      view.getByRole('textbox', { name: 'What this agent does' }),
    );
    const box = view.getByRole('textbox').parentElement;
    expect(view.getByText('Opus 5.5').parentElement?.parentElement).toBe(box);
    expect(view.getByText('regras').nextElementSibling).toBe(box);
    expect(box?.nextElementSibling).toBe(view.getByText('aviso'));
    expect(view.queryByRole('button')).toBeNull();
  });

  test('[PROMPT-BUS-U02] the field fills the height left of the box, in a monospaced font, without its own border, and the count follows what is typed', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<Editing initial="# Revisora" />);
    const view = within(container);
    const field = view.getByRole('textbox', { name: 'What this agent does' });
    expect(
      field.className.endsWith(
        'min-h-72 flex-1 resize-none bg-transparent px-2 py-1.5 font-mono leading-relaxed',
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
