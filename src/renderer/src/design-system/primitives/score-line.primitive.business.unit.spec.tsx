import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ScoreLine } from './score-line.primitive';

describe('ScoreLine', () => {
  test('[SCOREL-BUS-U01] a round that passed: the green badge with the tick, what it is, the verdict and the score under it, not pressable', () => {
    const { container } = render(
      <ScoreLine passed title="Evals · rodada 1 de 3" verdict="Todos passaram">
        <p>placar</p>
      </ScoreLine>,
    );
    const badge = container.querySelector('svg')?.parentElement;
    expect(badge?.className).toBe(
      'flex size-5 shrink-0 items-center justify-center rounded-full bg-positive text-chrome',
    );
    expect(container.querySelector('[data-icon]')?.getAttribute('data-icon')).toBe('ok');
    expect(within(container).getByText('Todos passaram').className).toContain('text-positive');
    expect(container.textContent).toBe('Evals · rodada 1 de 3Todos passaramplacar');
    expect(container.querySelector('button')).toBe(null);
  });

  test('[SCOREL-BUS-U02] a round that failed: the red badge with the x and the verdict in red', () => {
    const { container } = render(
      <ScoreLine passed={false} title="Evals" verdict="Alguns falharam">
        <p>placar</p>
      </ScoreLine>,
    );
    expect(container.querySelector('svg')?.parentElement?.className).toContain('bg-danger');
    expect(container.querySelector('[data-icon]')?.getAttribute('data-icon')).toBe('close');
    expect(within(container).getByText('Alguns falharam').className).toContain('text-danger');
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
