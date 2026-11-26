import type { ReactElement } from 'react';
import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { TextField } from './text-field.primitive';

const NOTHING = (): void => undefined;
const INPUT =
  'rounded-md border border-border bg-background px-3 py-1.5 text-text outline-none focus:border-accent';

/** O campo que o TextField produz, achado pelo rótulo. */
function inputOf(field: ReactElement, label: string): HTMLInputElement {
  return within(render(field).container).getByLabelText<HTMLInputElement>(label);
}

describe('TextField', () => {
  test('[FIELD-BUS-U01] is a text input labelled by its label, empty placeholder by default', () => {
    const { container } = render(<TextField label="Nome" onChange={NOTHING} value="Ana" />);
    expect(container.innerHTML).toBe(
      `<label class="flex flex-col gap-1 text-sm text-muted">Nome<input class="${INPUT}" placeholder="" type="text" value="Ana"></label>`,
    );
  });

  test('[FIELD-BUS-U02] shows the placeholder while empty', () => {
    const input = inputOf(
      <TextField label="Chave" onChange={NOTHING} placeholder="sk-..." value="" />,
      'Chave',
    );
    expect(input.getAttribute('placeholder')).toBe('sk-...');
    expect(input.value).toBe('');
  });

  test('[FIELD-BUS-U03] hands the typed value to onChange', () => {
    const typed: string[] = [];
    const input = inputOf(
      <TextField label="Nome" onChange={(value) => typed.push(value)} value="" />,
      'Nome',
    );
    fireEvent.change(input, { target: { value: 'Imago' } });
    expect(typed).toStrictEqual(['Imago']);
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
});
