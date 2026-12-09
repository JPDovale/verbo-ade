import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ReasoningComponent } from './reasoning.component';

describe('ReasoningComponent', () => {
  test('[REASON-BUS-U01] a recorded reasoning starts closed, showing only its first line, and opens on click', () => {
    document.documentElement.lang = 'pt';
    const view = within(
      render(<ReasoningComponent text={'Primeiro passo\nSegundo passo'} />).container,
    );
    const toggle = view.getByRole('button');
    // Fechado: o nome e só o começo do que pensou
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toBe('PensamentoPrimeiro passo');
    fireEvent.click(toggle);
    // Aberto: o texto inteiro embaixo, com as quebras como vieram
    expect(view.getByRole('button').getAttribute('aria-expanded')).toBe('true');
    expect(view.getByText(/Segundo passo/).textContent).toBe('Primeiro passo\nSegundo passo');
  });

  test('[REASON-BUS-U02] a reasoning still arriving starts open under the thinking label and closes on click', () => {
    document.documentElement.lang = 'en';
    const view = within(render(<ReasoningComponent live text={'Looking around'} />).container);
    const toggle = view.getByRole('button');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('Thinking…');
    expect(view.getByText('Looking around').tagName).toBe('DIV');
    fireEvent.click(toggle);
    expect(view.getByRole('button').getAttribute('aria-expanded')).toBe('false');
    expect(view.getByRole('button').textContent).toBe('Thinking…Looking around');
  });
});
