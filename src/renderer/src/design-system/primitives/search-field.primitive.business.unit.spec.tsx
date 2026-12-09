import { fireEvent, render, within } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { describe, expect, test } from 'vitest';
import { SearchField } from './search-field.primitive';

/** O campo com o valor guardado, como quem o usa guarda. */
function Harness({ typed }: { readonly typed: string[] }): ReactElement {
  const [value, setValue] = useState('');
  return (
    <SearchField
      label="Search conversations"
      onChange={(next) => {
        typed.push(next);
        setValue(next);
      }}
      value={value}
    />
  );
}

describe('SearchField', () => {
  test('[SRCHFD-BUS-U01] is a low line with the magnifier and a search box named and hinted by its label', () => {
    const { container } = render(<Harness typed={[]} />);
    const box = within(container).getByRole('searchbox', { name: 'Search conversations' });
    expect(box.getAttribute('placeholder')).toBe('Search conversations');
    expect(container.firstElementChild?.tagName).toBe('LABEL');
    expect(container.firstElementChild?.className).toBe(
      'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg bg-line px-2.5 text-faint transition-colors focus-within:text-text hover:bg-line-strong',
    );
    expect(container.querySelector('svg')?.getAttribute('class')).toBe(
      'lucide lucide-search shrink-0 size-4',
    );
  });

  test('[SRCHFD-BUS-U02] what is typed goes out as it is typed, and Esc clears it', () => {
    const typed: string[] = [];
    const { container } = render(<Harness typed={typed} />);
    const box = within(container).getByRole('searchbox');
    fireEvent.change(box, { target: { value: 'login' } });
    expect(box.getAttribute('value')).toBe('login');
    fireEvent.keyDown(box, { key: 'Enter' });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box.getAttribute('value')).toBe('');
    expect(typed).toStrictEqual(['login', '']);
  });
});
