import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Checkbox } from './checkbox.primitive';

describe('Checkbox', () => {
  test('[CHECKB-BUS-U01] says whether it is checked, and pressing asks for the opposite', () => {
    const asked: boolean[] = [];
    const { container } = render(
      <Checkbox checked label="Subir db" onChange={(checked) => asked.push(checked)} />,
    );
    const box = within(container).getByRole('checkbox', { name: 'Subir db' });
    expect(box instanceof HTMLInputElement && box.checked).toBe(true);
    fireEvent.click(box);
    expect(asked).toStrictEqual([false]);
  });

  test('[CHECKB-BUS-U02] unchecked, the mark is hidden and pressing asks to check it', () => {
    const asked: boolean[] = [];
    const { container } = render(
      <Checkbox checked={false} label="Subir db" onChange={(checked) => asked.push(checked)} />,
    );
    const box = within(container).getByRole('checkbox', { name: 'Subir db' });
    expect(box instanceof HTMLInputElement && box.checked).toBe(false);
    expect(box.parentElement?.className.includes('text-transparent')).toBe(true);
    fireEvent.click(box);
    expect(asked).toStrictEqual([true]);
  });
});
