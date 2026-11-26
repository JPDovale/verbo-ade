import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { List } from './list.primitive';

describe('List', () => {
  test('[LIST-BUS-U01] is an inline list in a pill as wide as its items', () => {
    const { container } = render(
      <List>
        <li>um</li>
        <li>dois</li>
      </List>,
    );
    expect(container.innerHTML).toBe(
      '<ul class="flex w-fit items-center overflow-hidden rounded-3xl bg-surface py-3 font-mono"><li>um</li><li>dois</li></ul>',
    );
    expect(within(container).getAllByRole('listitem')).toHaveLength(2);
  });
});
