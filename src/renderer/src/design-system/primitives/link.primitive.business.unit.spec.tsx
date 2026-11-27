import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Link } from './link.primitive';

describe('Link', () => {
  test('[LINK-BUS-U01] is a discreet link that opens the page outside the app', () => {
    const { container } = render(<Link href="https://exemplo.com/login">Abrir de novo</Link>);
    expect(container.innerHTML).toBe(
      '<a class="text-xs text-muted underline-offset-2 hover:text-text hover:underline" href="https://exemplo.com/login" rel="noreferrer" target="_blank">Abrir de novo</a>',
    );
  });
});
