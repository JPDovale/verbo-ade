import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Code } from './code.primitive';

describe('Code', () => {
  test('[CODE-BUS-U01] shows the snippet as inline code, in the monospaced font of the theme', () => {
    const { container } = render(<Code>F12</Code>);
    expect(container.innerHTML).toBe(
      '<code class="rounded bg-surface px-1 py-0.5 font-mono text-xs">F12</code>',
    );
  });
});
