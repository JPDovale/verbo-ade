import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { List } from './list.primitive';

describe('List', () => {
  test('[LIST-BUS-U01] is a list in a translucent bar, hidden on small screens', () => {
    const { container } = render(
      <List>
        <li>um</li>
        <li>dois</li>
      </List>,
    );
    expect(container.innerHTML).toBe(
      '<ul class="absolute bottom-8 flex items-center overflow-hidden rounded-3xl bg-surface py-4 font-mono backdrop-blur-xl max-md:hidden"><li>um</li><li>dois</li></ul>',
    );
    expect(within(container).getAllByRole('listitem')).toHaveLength(2);
  });
});
