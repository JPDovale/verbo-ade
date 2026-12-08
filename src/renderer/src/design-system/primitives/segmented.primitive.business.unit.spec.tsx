import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { Segmented } from './segmented.primitive';

describe('Segmented', () => {
  test('[SEGMEN-BUS-U01] the options side by side, the chosen one pressed; pressing another chooses it', () => {
    const onChoose = vi.fn();
    render(
      <Segmented
        label="Mostrar o prompt"
        onChoose={onChoose}
        options={[
          { id: 'read', name: 'Ler' },
          { id: 'edit', name: 'Editar' },
        ]}
        selected="read"
      />,
    );
    expect(screen.getByRole('group', { name: 'Mostrar o prompt' }).tagName).toBe('FIELDSET');
    expect(screen.getByRole('button', { name: 'Ler' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Editar' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(onChoose).toHaveBeenCalledWith('edit');
  });
});
