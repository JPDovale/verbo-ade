import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { EditPress } from './edit-press.primitive';

describe('EditPress', () => {
  test('[EDITPR-BUS-U01] a drawing pressed to edit, with the pencil; open, it says so', () => {
    const onPress = vi.fn();
    const { rerender } = render(
      <EditPress label="Trocar ícone e cor" onPress={onPress} pressed={false}>
        <span>rosto</span>
      </EditPress>,
    );
    const button = screen.getByRole('button', { name: 'Trocar ícone e cor' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.querySelector('svg')).toBeInstanceOf(SVGElement);
    fireEvent.click(button);
    expect(onPress).toHaveBeenCalledOnce();
    rerender(
      <EditPress label="Trocar ícone e cor" onPress={onPress} pressed>
        <span>rosto</span>
      </EditPress>,
    );
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.className).toBe(
      'relative flex shrink-0 rounded-4xl outline-2 outline-offset-4 transition outline-accent',
    );
  });
});
