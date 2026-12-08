import type { ReactElement } from 'react';
import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { TextField } from './text-field.primitive';

const NOTHING = (): void => undefined;
const INPUT =
  'w-full min-w-0 border border-line bg-chrome px-2.5 text-text outline-none placeholder:text-faint focus:border-accent h-8 rounded-md text-sm';

/** O campo que o TextField produz, achado pelo nome. */
function inputOf(field: ReactElement, label: string): HTMLInputElement {
  return within(render(field).container).getByLabelText<HTMLInputElement>(label);
}

describe('TextField', () => {
  test('[FIELD-BUS-U01] is a text input named by the label, which is also the placeholder', () => {
    const { container } = render(<TextField label="Nome" onChange={NOTHING} value="Ana" />);
    expect(container.innerHTML).toBe(
      `<input aria-label="Nome" class="${INPUT}" placeholder="Nome" spellcheck="false" type="text" value="Ana">`,
    );
    expect(document.activeElement).toBe(document.body);
  });

  test('[FIELD-BUS-U02] takes the focus when focused', () => {
    const input = inputOf(<TextField focused label="Chave" onChange={NOTHING} value="" />, 'Chave');
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('');
  });

  test('[FIELD-BUS-U03] hands the typed value to onChange', () => {
    const typed: string[] = [];
    const input = inputOf(
      <TextField label="Nome" onChange={(value) => typed.push(value)} value="" />,
      'Nome',
    );
    fireEvent.change(input, { target: { value: 'Verbo ADE' } });
    expect(typed).toStrictEqual(['Verbo ADE']);
  });

  test('[FIELD-BUS-U04] hides the text of a secret', () => {
    const input = inputOf(
      <TextField label="API key" onChange={NOTHING} secret value="sk-1" />,
      'API key',
    );
    expect(input.getAttribute('type')).toBe('password');
    expect(input.value).toBe('sk-1');
  });

  test('[FIELD-BUS-U05] shows the text when explicitly not a secret', () => {
    const input = inputOf(
      <TextField label="Conta" onChange={NOTHING} secret={false} value="ana" />,
      'Conta',
    );
    expect(input.getAttribute('type')).toBe('text');
  });

  test('[FIELD-BUS-U06] calls onSubmit on Enter, and not on other keys', () => {
    const submitted: string[] = [];
    const input = inputOf(
      <TextField
        label="Código"
        onChange={NOTHING}
        onSubmit={() => submitted.push('submit')}
        value="123"
      />,
      'Código',
    );
    fireEvent.keyDown(input, { key: 'a' });
    expect(submitted).toStrictEqual([]);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(submitted).toStrictEqual(['submit']);
  });

  test('[FIELD-BUS-U07] Enter without onSubmit does nothing', () => {
    const typed: string[] = [];
    const input = inputOf(
      <TextField label="Nome" onChange={(value) => typed.push(value)} value="Ana" />,
      'Nome',
    );
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(typed).toStrictEqual([]);
    expect(input.value).toBe('Ana');
  });

  test('[FIELD-BUS-U08] takes the focus once it becomes focused', () => {
    const before = within(render(<button type="button">antes</button>).container).getByRole(
      'button',
    );
    before.focus();
    const { container, rerender } = render(
      <TextField focused={false} label="Chave" onChange={NOTHING} value="" />,
    );
    expect(document.activeElement).toBe(before);
    rerender(<TextField focused label="Chave" onChange={NOTHING} value="" />);
    expect(document.activeElement).toBe(within(container).getByLabelText('Chave'));
  });
});
