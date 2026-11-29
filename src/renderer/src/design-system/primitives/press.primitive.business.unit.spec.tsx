import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Press } from './press.primitive';

describe('Press', () => {
  test('[PRESS-BUS-U01] what it shows is a button with a name of its own', () => {
    const presses: string[] = [];
    const { container } = render(
      <Press label="Ver print.png" onPress={() => presses.push('press')}>
        <span>imagem</span>
      </Press>,
    );
    const button = within(container).getByRole('button', { name: 'Ver print.png' });
    expect(button.textContent).toBe('imagem');
    expect(button.getAttribute('title')).toBe('Ver print.png');
    fireEvent.click(button);
    expect(presses).toStrictEqual(['press']);
  });
});
