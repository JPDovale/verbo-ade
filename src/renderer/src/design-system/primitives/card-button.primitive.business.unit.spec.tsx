import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { CardButton } from './card-button.primitive';

describe('CardButton', () => {
  test('[CARDBT-BUS-U01] is one button with the label, its content inside, and opens on press', () => {
    const onPress = vi.fn();
    render(
      <CardButton label="Abrir Revisor" onPress={onPress}>
        <span>Revisor</span>
        <span>começo do prompt</span>
      </CardButton>,
    );
    const button = screen.getByRole('button', { name: 'Abrir Revisor' });
    expect(button.textContent).toBe('Revisorcomeço do prompt');
    fireEvent.click(button);
    expect(onPress).toHaveBeenCalledOnce();
  });
});
