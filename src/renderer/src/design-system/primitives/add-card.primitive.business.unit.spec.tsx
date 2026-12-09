import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { AddCard } from './add-card.primitive';

describe('AddCard', () => {
  test('[ADDCRD-BUS-U01] a dashed card with the plus and the name, that asks for one more', () => {
    const asked: string[] = [];
    const { container } = render(<AddCard label="Novo eval" onPress={() => asked.push('add')} />);
    const button = within(container).getByRole('button', { name: 'Novo eval' });
    expect(button.className.includes('border-dashed')).toBe(true);
    fireEvent.click(button);
    expect(asked).toStrictEqual(['add']);
  });
});
