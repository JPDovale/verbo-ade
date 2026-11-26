import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Text } from './text.primitive';

/** O HTML que o Text produz. */
function htmlOf(text: ReactElement): string {
  return render(text).container.innerHTML;
}

describe('Text', () => {
  test('[TEXT-BUS-U01] is a paragraph in the body size and the default tone by default', () => {
    expect(htmlOf(<Text>Olá</Text>)).toBe('<p class="text-base font-semibold text-text">Olá</p>');
  });

  test('[TEXT-BUS-U02] takes the small, body or title size of the theme', () => {
    expect(htmlOf(<Text size="small">a</Text>)).toBe(
      '<p class="text-sm font-semibold text-text">a</p>',
    );
    expect(htmlOf(<Text size="body">a</Text>)).toBe(
      '<p class="text-base font-semibold text-text">a</p>',
    );
    expect(htmlOf(<Text size="title">a</Text>)).toBe(
      '<p class="px-3 py-4 text-center text-3xl font-bold max-md:text-xl text-text">a</p>',
    );
  });

  test('[TEXT-BUS-U03] takes the default, muted or accent tone of the theme', () => {
    expect(htmlOf(<Text tone="default">a</Text>)).toBe(
      '<p class="text-base font-semibold text-text">a</p>',
    );
    expect(htmlOf(<Text tone="muted">a</Text>)).toBe(
      '<p class="text-base font-semibold text-muted">a</p>',
    );
    expect(htmlOf(<Text tone="accent">a</Text>)).toBe(
      '<p class="text-base font-semibold bg-linear-315 from-accent-strong from-55% to-accent bg-clip-text text-transparent">a</p>',
    );
  });

  test('[TEXT-BUS-U04] combines size and tone', () => {
    expect(
      htmlOf(
        <Text size="small" tone="muted">
          a
        </Text>,
      ),
    ).toBe('<p class="text-sm font-semibold text-muted">a</p>');
  });

  test('[TEXT-BUS-U05] inside another text, is a span with only the tone, keeping the size around it', () => {
    expect(htmlOf(<Text inline>a</Text>)).toBe('<span class="text-text">a</span>');
    expect(
      htmlOf(
        <Text inline size="title" tone="muted">
          a
        </Text>,
      ),
    ).toBe('<span class="text-muted">a</span>');
    expect(
      htmlOf(
        <Text inline tone="accent">
          a
        </Text>,
      ),
    ).toBe(
      '<span class="bg-linear-315 from-accent-strong from-55% to-accent bg-clip-text text-transparent">a</span>',
    );
  });

  test('[TEXT-BUS-U06] is a paragraph when explicitly not inline', () => {
    expect(htmlOf(<Text inline={false}>a</Text>)).toBe(
      '<p class="text-base font-semibold text-text">a</p>',
    );
  });

  test('[TEXT-BUS-U07] takes the heading size of the theme, larger and bold', () => {
    expect(htmlOf(<Text size="heading">a</Text>)).toBe(
      '<p class="text-lg font-bold text-text">a</p>',
    );
  });
});
