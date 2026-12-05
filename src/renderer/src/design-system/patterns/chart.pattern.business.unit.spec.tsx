import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Chart } from './chart.pattern';

describe('Chart', () => {
  test('[CHART-BUS-U01] puts the title above the legend, one colour dot and name per series, and the chart below', () => {
    const { container } = render(
      <Chart
        legend={[
          { label: 'Entrada', tone: 'info' },
          { label: 'Saída', tone: 'amber' },
        ]}
        title="Tokens por agente"
      >
        <i>gráfico</i>
      </Chart>,
    );
    const view = within(container);
    expect(container.firstElementChild?.textContent).toBe(
      'Tokens por agenteEntradaEntradaSaídaSaídagráfico',
    );
    expect(view.getAllByRole('img').map((dot) => dot.getAttribute('aria-label'))).toStrictEqual([
      'Entrada',
      'Saída',
    ]);
  });

  test('[CHART-BUS-U02] without a legend, only the title and the chart', () => {
    const { container } = render(
      <Chart title="Tarefas por dia">
        <i>calendário</i>
      </Chart>,
    );
    expect(container.firstElementChild?.childElementCount).toBe(2);
    expect(container.firstElementChild?.textContent).toBe('Tarefas por diacalendário');
  });
});
