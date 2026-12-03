import { act, fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { CopyComponent } from './copy.component';

describe('CopyComponent', () => {
  test('[COPY0-BUS-U01] copies the text as it came and says so for a moment, then goes back to copy', async () => {
    document.documentElement.lang = 'pt';
    const copied: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: (text: string) => Promise.resolve(void copied.push(text)) },
    });
    vi.useFakeTimers();
    const view = within(render(<CopyComponent text={'# Título\n\n- um'} />).container);
    await act(async () => {
      fireEvent.click(view.getByRole('button', { name: 'Copiar a resposta' }));
      await Promise.resolve();
    });
    expect(copied).toStrictEqual(['# Título\n\n- um']);
    expect(view.getByRole('button', { name: 'Copiada' }).tagName).toBe('BUTTON');
    act(() => vi.advanceTimersByTime(1500));
    expect(view.getByRole('button', { name: 'Copiar a resposta' }).tagName).toBe('BUTTON');
    vi.useRealTimers();
  });
});
