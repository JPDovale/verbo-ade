import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Code } from './code.primitive';

describe('Code', () => {
  test('[CODE-BUS-U01] shows the snippet as inline code, in the monospaced font of the theme', () => {
    const { container } = render(<Code>F12</Code>);
    expect(container.innerHTML).toBe(
      '<code class="rounded-xs bg-surface-raised px-1.5 py-0.5 font-mono text-sm font-semibold">F12</code>',
    );
  });
});
