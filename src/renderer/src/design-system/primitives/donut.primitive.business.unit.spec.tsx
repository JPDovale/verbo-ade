import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Donut } from './donut.primitive';

/** Cada fatia desenhada: a cor, quanto ocupa da volta e onde começa. */
const slices = (container: HTMLElement) =>
  [...container.querySelectorAll('circle')]
    .slice(1)
    .map((circle) => [
      circle.getAttribute('class'),
      circle.getAttribute('stroke-dasharray'),
      circle.getAttribute('stroke-dashoffset'),
    ]);

describe('Donut', () => {
  test('[DONUT-BUS-U01] splits the ring by the parts, from the top, with a gap between them and the total in the middle', () => {
    const { container } = render(
      <Donut
        label="Aceito 3, Revertido 1"
        parts={[
          { value: 3, tone: 'positive' },
          { value: 0, tone: 'info' },
          { value: 1, tone: 'danger' },
        ]}
      >
        4
      </Donut>,
    );
    const figure = within(container).getByRole('figure', { name: 'Aceito 3, Revertido 1' });
    expect(within(figure).getByText('4').textContent).toBe('4');
    expect(slices(container)).toStrictEqual([
      ['fill-none stroke-positive', '73.8 26.2', '0'],
      ['fill-none stroke-danger', '23.8 76.2', '-75'],
    ]);
  });

  test('[DONUT-BUS-U02] a single part closes the ring, and nothing to show leaves only the track', () => {
    const one = render(<Donut label="Aberto 2" parts={[{ value: 2, tone: 'info' }]} />);
    expect(slices(one.container)).toStrictEqual([
      ['fill-none stroke-syntax-property', '100 0', '0'],
    ]);
    const none = render(<Donut label="Nada" parts={[]} />);
    expect(slices(none.container)).toStrictEqual([]);
  });
});
