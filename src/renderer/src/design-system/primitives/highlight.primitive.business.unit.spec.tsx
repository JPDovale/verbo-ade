import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Highlight } from './highlight.primitive';

describe('Highlight', () => {
  test('[HILITE-BUS-U01] a one-line JSON is opened and coloured; one already in lines stays as it is', () => {
    const { container } = render(<Highlight text={'{"a":1}'} />);
    expect(container.textContent).toBe('{\n  "a": 1\n}');
    expect(container.querySelector('.text-syntax-property')?.textContent).toBe('"a"');
    expect(container.querySelector('.text-syntax-number')?.textContent).toBe('1');
    const lines = render(<Highlight text={'{\n"a":"b"}'} />);
    expect(lines.container.textContent).toBe('{\n"a":"b"}');
    expect(lines.container.querySelector('.text-syntax-string')?.textContent).toBe('"b"');
  });

  test('[HILITE-BUS-U02] a cut JSON is still JSON, and a long number is not rewritten', () => {
    const cut = render(<Highlight text={'{"query":"abc…'} />);
    expect(cut.container.querySelector('.text-syntax-property')?.textContent).toBe('"query"');
    const long = render(<Highlight text={'{"id":12345678901234567890}'} />);
    expect(long.container.textContent).toBe('{"id":12345678901234567890}');
  });

  test('[HILITE-BUS-U03] the output of a command marks failures, successes, paths and numbers', () => {
    const { container } = render(<Highlight text={'✓ src/a.ts:3 ok in 12ms, 1 failed'} />);
    expect(container.textContent).toBe('✓ src/a.ts:3 ok in 12ms, 1 failed');
    expect(
      Array.from(container.querySelectorAll('span'), (span) => [span.className, span.textContent]),
    ).toStrictEqual([
      ['text-positive', '✓'],
      ['text-syntax-function', 'src/a.ts:3'],
      ['text-positive', 'ok'],
      ['text-syntax-number', '12ms'],
      ['text-syntax-number', '1'],
      ['text-danger', 'failed'],
    ]);
  });

  test('[HILITE-BUS-U04] a diff, a given language and the code blocks of a Markdown get their own colours', () => {
    const diff = render(<Highlight text={'@@ -1 +1 @@\n-a\n+b'} />);
    expect(diff.container.querySelector('.text-danger')?.textContent).toBe('-a');
    expect(diff.container.querySelector('.text-positive')?.textContent).toBe('+b');
    const shell = render(<Highlight language="bash" text={'echo "oi"'} />);
    expect(shell.container.querySelector('.text-syntax-string')?.textContent).toBe('"oi"');
    const text = '## Fim\n```ts\nconst a = 1;\n```\n';
    const document = render(<Highlight text={text} />);
    expect(document.container.textContent).toBe(text);
    expect(document.container.querySelector('.text-syntax-keyword')?.textContent).toBe('const');
  });

  test('[HILITE-BUS-U05] an output coloured by the terminal keeps its colours, without the codes', () => {
    const { container } = render(
      <Highlight text={'a \u001b[32mok\u001b[39m \u001b[2K\u001b[38;5;34mx\u001b[0m'} />,
    );
    expect(container.textContent).toBe('a ok x');
    expect(container.querySelector('.text-positive')?.textContent).toBe('ok');
    expect(container.querySelectorAll('[class]').length).toBe(1);
  });

  test('[HILITE-BUS-U06] a huge text goes as it is, without colours', () => {
    const text = `{"a":"${'x'.repeat(100_000)}"}`;
    const { container } = render(<Highlight text={text} />);
    expect(container.innerHTML).toBe(text);
  });
});
