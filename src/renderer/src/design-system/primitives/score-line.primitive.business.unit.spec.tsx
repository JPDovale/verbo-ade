import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ScoreLine } from './score-line.primitive';

describe('ScoreLine', () => {
  test('[SCOREL-BUS-U01] a round that passed: a small green tick, no frame, what it is, the verdict and the score under it, not pressable', () => {
    const { container } = render(
      <ScoreLine passed title="Evals · rodada 1 de 3" verdict="Todos passaram">
        <p>placar</p>
      </ScoreLine>,
    );
    // Só o sinal, pequeno, na cor de como terminou; sem fio em volta.
    const mark = container.querySelector('[data-icon]');
    expect(mark?.getAttribute('data-icon')).toBe('ok');
    expect(mark?.getAttribute('class')).toBe('lucide lucide-check shrink-0 size-3.5 text-positive');
    expect(container.firstElementChild?.className).toBe(
      'flex w-full min-w-0 flex-col gap-2 rounded-lg px-1 py-1.5',
    );
    expect(within(container).getByText('Todos passaram').className).toBe(
      'shrink-0 text-xs font-medium text-positive',
    );
    expect(container.textContent).toBe('Evals · rodada 1 de 3Todos passaramplacar');
    expect(container.querySelector('button')).toBe(null);
  });

  test('[SCOREL-BUS-U02] a round that failed: a small red x and the verdict in red', () => {
    const { container } = render(
      <ScoreLine passed={false} title="Evals" verdict="Alguns falharam">
        <p>placar</p>
      </ScoreLine>,
    );
    const mark = container.querySelector('[data-icon]');
    expect(mark?.getAttribute('data-icon')).toBe('close');
    expect(mark?.getAttribute('class')).toBe('lucide lucide-x shrink-0 size-3.5 text-danger');
    expect(within(container).getByText('Alguns falharam').className).toBe(
      'shrink-0 text-xs font-medium text-danger',
    );
  });

  test('[SCOREL-BUS-U03] pressable, the whole card says at the end what it does and presses as one', () => {
    const pressed: string[] = [];
    const { container } = render(
      <ScoreLine
        hint="Abrir a execução"
        onPress={() => pressed.push('run')}
        passed
        title="Evals"
        verdict="Todos passaram"
      >
        <p>placar</p>
      </ScoreLine>,
    );
    const button = within(container).getByRole('button');
    expect(button.textContent).toBe('EvalsTodos passaramAbrir a execuçãoplacar');
    fireEvent.click(button);
    expect(pressed).toStrictEqual(['run']);
  });
});
