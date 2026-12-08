import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Columns } from './columns.primitive';

describe('Columns', () => {
  test('[COLUMN-BUS-U01] the main and the side column, which wraps below when there is no room', () => {
    const { container } = render(<Columns main={<p>prompt</p>} side={<p>modelo</p>} />);
    const root = container.firstElementChild;
    expect(root?.className).toBe('flex min-w-0 flex-wrap items-start gap-8');
    expect(Array.from(root?.children ?? [], (column) => column.textContent)).toStrictEqual([
      'prompt',
      'modelo',
    ]);
  });
});
