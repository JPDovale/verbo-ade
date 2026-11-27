import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { TextArea } from './text-area.primitive';

describe('TextArea', () => {
  test('[TEXTAR-BUS-U01] is a multi-line field named by the label, with the label as placeholder by default', () => {
    const { container } = render(
      <TextArea label="Prompt" onChange={() => {}} value="Revisa PRs." />,
    );
    expect(container.innerHTML).toBe(
      '<textarea aria-label="Prompt" class="min-h-28 w-full min-w-0 resize-y rounded-md border border-line bg-chrome px-2.5 py-2 text-sm text-text outline-none placeholder:text-faint focus:border-accent" placeholder="Prompt" rows="5" spellcheck="false">Revisa PRs.</textarea>',
    );
  });

  test('[TEXTAR-BUS-U02] shows the placeholder it is given', () => {
    const { container } = render(
      <TextArea label="Prompt" onChange={() => {}} placeholder="Descreva o papel" value="" />,
    );
    expect(within(container).getByLabelText('Prompt').getAttribute('placeholder')).toBe(
      'Descreva o papel',
    );
  });

  test('[TEXTAR-BUS-U03] hands each change to onChange', () => {
    const typed: string[] = [];
    const { container } = render(
      <TextArea label="Prompt" onChange={(value) => typed.push(value)} value="" />,
    );
    fireEvent.change(within(container).getByLabelText('Prompt'), {
      target: { value: 'Linha 1\nLinha 2' },
    });
    expect(typed).toStrictEqual(['Linha 1\nLinha 2']);
  });

  test('[TEXTAR-BUS-U04] Ctrl+Enter or Cmd+Enter hands the text over; a plain Enter only types', () => {
    const submitted: string[] = [];
    const { container } = render(
      <TextArea
        label="Mensagem"
        onChange={() => {}}
        onSubmit={() => submitted.push('submit')}
        value="Oi"
      />,
    );
    const field = within(container).getByLabelText('Mensagem');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(submitted).toStrictEqual([]);
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(field, { key: 'Enter', metaKey: true });
    expect(submitted).toStrictEqual(['submit', 'submit']);
  });
});
