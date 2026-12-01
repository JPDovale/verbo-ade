import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Proportion } from './proportion.primitive';

describe('Proportion', () => {
  test('[PROPOR-BUS-U01] splits the whole width between the parts, with a gap before each one after the first', () => {
    const { container } = render(
      <Proportion
        label="Aceito 3, Revertido 1"
        parts={[
          { value: 3, tone: 'positive' },
          { value: 0, tone: 'accent' },
          { value: 1, tone: 'danger' },
        ]}
      />,
    );
    expect(container.innerHTML).toBe(
      '<svg aria-label="Aceito 3, Revertido 1" class="shrink-0 overflow-hidden rounded-full h-1.5 w-full" preserveAspectRatio="none" role="img" viewBox="0 0 1000 10">' +
        '<title>Aceito 3, Revertido 1</title>' +
        '<rect class="fill-line" height="10" width="1000"></rect>' +
        '<rect class="fill-positive" height="10" width="750" x="0"></rect>' +
        '<rect class="fill-danger" height="10" width="244" x="756"></rect></svg>',
    );
  });

  test('[PROPOR-BUS-U02] with a maximum, the rest stays on the track; an empty start leaves room without a gap', () => {
    const { container } = render(
      <Proportion
        label="vega · 30 s"
        max={100}
        parts={[
          { value: 50, tone: 'none' },
          { value: 25, tone: 'amber' },
        ]}
        size="mini"
      />,
    );
    const rects = [...container.querySelectorAll('rect')].map((rect) => [
      rect.getAttribute('class'),
      rect.getAttribute('x'),
      rect.getAttribute('width'),
    ]);
    expect(rects).toStrictEqual([
      ['fill-line', null, '1000'],
      ['fill-none', '0', '500'],
      ['fill-syntax-number', '500', '250'],
    ]);
    expect(container.querySelector('svg')?.getAttribute('class')).toBe(
      'shrink-0 overflow-hidden rounded-full h-1 w-16',
    );
  });
});
