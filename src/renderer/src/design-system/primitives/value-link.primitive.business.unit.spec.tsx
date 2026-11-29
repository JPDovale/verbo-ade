import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ValueLink } from './value-link.primitive';

describe('ValueLink', () => {
  test('[VALINK-BUS-U01] a pressable line with the name and the value', () => {
    const pressed: string[] = [];
    const { container } = render(
      <ValueLink label="Abrir" name="PORT" onPress={() => pressed.push('press')} value="20001" />,
    );
    const line = within(container).getByRole('button', { name: 'Abrir' });
    expect(line.textContent).toBe('PORT20001');
    fireEvent.click(line);
    expect(pressed).toStrictEqual(['press']);
  });
});
