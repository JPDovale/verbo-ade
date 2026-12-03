import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Output } from './output.primitive';

describe('Output', () => {
  test('[OUTPUT-BUS-U01] shows the output of a command in a monospaced block that scrolls when long', () => {
    const { container } = render(<Output text={'$ ls\ntotal 0'} />);
    expect(container.innerHTML).toBe(
      '<pre class="max-h-80 overflow-auto rounded-md bg-chrome px-3 py-2 font-mono text-xs break-all whitespace-pre-wrap text-muted select-text">$ ls\ntotal <span class="text-syntax-number">0</span></pre>',
    );
  });
});
