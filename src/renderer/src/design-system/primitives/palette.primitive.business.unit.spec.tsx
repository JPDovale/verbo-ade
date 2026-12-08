import { fireEvent, render, within } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { describe, expect, test } from 'vitest';
import { Palette } from './palette.primitive';

/** A busca com o que foi escrito guardado e o que ela fez anotado. */
function Harness({ done }: { readonly done: string[] }): ReactElement {
  const [query, setQuery] = useState('');
  return (
    <Palette
      label="Search conversations"
      onLeave={() => done.push('saiu')}
      onQuery={setQuery}
      query={query}
    >
      <button onClick={() => done.push(`abriu ${query}`)} type="button">
        Primeira
      </button>
      <button onClick={() => done.push('segunda')} type="button">
        Segunda
      </button>
    </Palette>
  );
}

describe('Palette', () => {
  test('[PALETT-BUS-U01] is a box on top of the whole app, named by its label, with the field and what was found below it', () => {
    const { container } = render(<Harness done={[]} />);
    const box = within(container).getByRole('dialog', { name: 'Search conversations' });
    expect(box).toHaveProperty('open', true);
    expect(within(box).getByRole('searchbox', { name: 'Search conversations' }).tagName).toBe(
      'INPUT',
    );
    expect(
      within(box)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toStrictEqual(['Primeira', 'Segunda']);
    expect(box.firstElementChild?.className).toBe(
      'relative flex max-h-full min-h-0 w-full max-w-xl flex-col gap-2 rounded-xl border border-line glass p-2',
    );
  });

  test('[PALETT-BUS-U02] Enter in the field opens the first thing found; Esc and a click outside the box ask to leave, a click inside does not', () => {
    const done: string[] = [];
    const { container } = render(<Harness done={done} />);
    const view = within(container);
    const field = view.getByRole('searchbox');
    fireEvent.change(field, { target: { value: 'login' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.keyDown(field, { key: 'Escape' });
    fireEvent.click(view.getByRole('dialog'));
    fireEvent.click(view.getByRole('dialog').firstElementChild ?? field);
    fireEvent.keyDown(view.getByRole('button', { name: 'Segunda' }), { key: 'Enter' });
    expect(done).toStrictEqual(['abriu login', 'saiu', 'saiu']);
  });
});
