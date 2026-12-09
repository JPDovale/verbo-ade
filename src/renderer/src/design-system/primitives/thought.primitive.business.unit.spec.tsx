import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Thought } from './thought.primitive';

const TEXT = 'Primeiro olho os testes.\nDepois mudo o código.';

describe('Thought', () => {
  test('[THOUGH-BUS-U01] closed, one line in a frame: the icon, the name and the first line of what it thought', () => {
    const toggled: string[] = [];
    const { container } = render(
      <Thought label="Pensamento" onToggle={() => toggled.push('x')} open={false} text={TEXT} />,
    );
    const button = within(container).getByRole('button');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.textContent).toBe('PensamentoPrimeiro olho os testes.');
    expect(container.querySelector('[data-icon="thought"]')).not.toBeNull();
    expect(container.firstElementChild?.className).toBe(
      'flex min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface',
    );
    fireEvent.click(button);
    expect(toggled).toStrictEqual(['x']);
  });

  test('[THOUGH-BUS-U02] open, the whole text under the line, keeping its breaks, not in italics', () => {
    const { container } = render(
      <Thought label="Pensamento" onToggle={() => {}} open text={TEXT} />,
    );
    expect(within(container).getByRole('button').textContent).toBe('Pensamento');
    const body = within(container).getByText(/Depois mudo/);
    expect(body.textContent).toBe(TEXT);
    // Mantém as quebras e não fica em itálico.
    expect(body.className).toBe(
      'border-t border-line px-3 py-2 text-xs leading-relaxed break-words whitespace-pre-wrap text-muted select-text',
    );
    expect(body.tagName).toBe('DIV');
  });

  test('[THOUGH-BUS-U03] while it arrives, the icon pulses in the accent', () => {
    const { container } = render(
      <Thought label="Pensando…" live onToggle={() => {}} open text={TEXT} />,
    );
    expect(container.querySelector('[data-icon="thought"]')?.parentElement?.className).toBe(
      'flex shrink-0 animate-pulse text-accent',
    );
  });
});
