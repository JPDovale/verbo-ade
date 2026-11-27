import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ListItem } from './list-item.primitive';

describe('ListItem', () => {
  test('[LITEM-BUS-U01] is a plain item of the list', () => {
    const { container } = render(
      <ul>
        <ListItem>Node v24</ListItem>
      </ul>,
    );
    expect(container.innerHTML).toBe('<ul><li>Node v24</li></ul>');
  });
});
