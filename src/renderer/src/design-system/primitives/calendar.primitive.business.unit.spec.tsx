import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Calendar } from './calendar.primitive';

describe('Calendar', () => {
  test('[CALEND-BUS-U01] draws a square per day, lit and grown by its level, with the details on focus and the ends below', () => {
    const { container } = render(
      <Calendar
        days={[
          { key: 'a', level: 0, label: '29/11: nenhuma tarefa', tip: 'nada' },
          { key: 'b', level: 4, label: '30/11: 3 tarefas', tip: 'três tarefas' },
        ]}
        end="dez. de 2026"
        label="Tarefas por dia"
        start="nov. de 2026"
      />,
    );
    const view = within(container);
    const figure = view.getByRole('figure', { name: 'Tarefas por dia' });
    const [empty, full] = within(figure).getAllByRole('button');
    expect(empty?.firstElementChild?.className).toBe('rounded-full size-1 bg-line-strong');
    expect(full?.firstElementChild?.className).toBe('rounded-full size-2.5 bg-accent');
    expect(view.getByText('nov. de 2026').textContent).toBe('nov. de 2026');
    fireEvent.focus(full ?? document.body);
    expect(within(container.ownerDocument.body).getByRole('tooltip').textContent).toBe(
      'três tarefas',
    );
  });
});
