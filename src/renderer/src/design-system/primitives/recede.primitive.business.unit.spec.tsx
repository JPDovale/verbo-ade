import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Recede } from './recede.primitive';

describe('Recede', () => {
  test('[RECEDE-BUS-U01] stays behind, more transparent, and lights up whole under the mouse or with the focus inside', () => {
    const { container } = render(
      <Recede>
        <span>ls -la</span>
      </Recede>,
    );
    const back = container.firstElementChild;
    expect(back?.className).toBe(
      'flex min-w-0 flex-col opacity-60 transition-opacity focus-within:opacity-100 hover:opacity-100',
    );
    expect(back?.textContent).toBe('ls -la');
  });
});
