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
    expect(htmlOf(<Text>Olá</Text>)).toBe('<p class="text-sm text-text">Olá</p>');
  });

  test('[TEXT-BUS-U02] takes the small, body or heading size of the theme', () => {
    expect(htmlOf(<Text size="small">a</Text>)).toBe('<p class="text-xs text-text">a</p>');
    expect(htmlOf(<Text size="body">a</Text>)).toBe('<p class="text-sm text-text">a</p>');
    expect(htmlOf(<Text size="heading">a</Text>)).toBe(
      '<p class="text-base font-medium text-text">a</p>',
    );
  });

  test('[TEXT-BUS-U03] takes the default, muted, faint or danger tone of the theme', () => {
    expect(htmlOf(<Text tone="default">a</Text>)).toBe('<p class="text-sm text-text">a</p>');
    expect(htmlOf(<Text tone="muted">a</Text>)).toBe('<p class="text-sm text-muted">a</p>');
    expect(htmlOf(<Text tone="faint">a</Text>)).toBe('<p class="text-sm text-faint">a</p>');
    expect(htmlOf(<Text tone="danger">a</Text>)).toBe('<p class="text-sm text-danger">a</p>');
  });

  test('[TEXT-BUS-U04] combines size and tone', () => {
    expect(
      htmlOf(
        <Text size="small" tone="muted">
          a
        </Text>,
      ),
    ).toBe('<p class="text-xs text-muted">a</p>');
  });

  test('[TEXT-BUS-U05] inline, is a span that shrinks and cuts the text, with the size and tone', () => {
    expect(htmlOf(<Text inline>a</Text>)).toBe(
      '<span class="min-w-0 truncate text-sm text-text">a</span>',
    );
    expect(
      htmlOf(
        <Text inline size="heading" tone="faint">
          a
        </Text>,
      ),
    ).toBe('<span class="min-w-0 truncate text-base font-medium text-faint">a</span>');
  });

  test('[TEXT-BUS-U06] is a paragraph when explicitly not inline', () => {
    expect(htmlOf(<Text inline={false}>a</Text>)).toBe('<p class="text-sm text-text">a</p>');
  });

  test('[TEXT-BUS-U07] numeric, its digits take the same width (dates and numbers line up)', () => {
    expect(
      htmlOf(
        <Text inline numeric size="small" tone="faint">
          01/12
        </Text>,
      ),
    ).toBe('<span class="min-w-0 truncate text-xs text-faint tabular-nums">01/12</span>');
  });

  test('[TEXT-BUS-U08] with lines, the paragraph is cut at that many lines', () => {
    expect(htmlOf(<Text lines={3}>a</Text>)).toBe(
      '<p class="text-sm text-text line-clamp-3">a</p>',
    );
  });

  test('[TEXT-BUS-U09] whole, an inline text cut short shows itself entire on hover', () => {
    expect(
      htmlOf(
        <Text inline size="small" whole>
          verbo/limites-globais-e-painel-inferior-legivel
        </Text>,
      ),
    ).toBe(
      '<span class="min-w-0 truncate text-xs text-text" title="verbo/limites-globais-e-painel-inferior-legivel">verbo/limites-globais-e-painel-inferior-legivel</span>',
    );
  });

  test('[TEXT-BUS-U10] tail, an inline text is cut from its start, the end in sight, and with whole shows itself entire on hover', () => {
    expect(
      htmlOf(
        <Text inline size="small" tail tone="faint">
          /home/ana/.verbo-ade/sandboxes/login
        </Text>,
      ),
    ).toBe(
      '<span class="block min-w-0 truncate text-left text-xs text-faint" dir="rtl"><bdi>/home/ana/.verbo-ade/sandboxes/login</bdi></span>',
    );
    expect(
      htmlOf(
        <Text inline size="small" tail tone="faint" whole>
          /home/ana/.verbo-ade/sandboxes/login
        </Text>,
      ),
    ).toBe(
      '<span class="block min-w-0 truncate text-left text-xs text-faint" dir="rtl" title="/home/ana/.verbo-ade/sandboxes/login"><bdi>/home/ana/.verbo-ade/sandboxes/login</bdi></span>',
    );
  });

  test('[TEXT-BUS-U11] widest, a number keeps the width of the widest it can be, whatever the value: in equal-width digits, to the right, never shrunk nor cut, the reserve hidden and not read', () => {
    expect(
      htmlOf(
        <Text inline size="small" tone="muted" widest="100%">
          9%
        </Text>,
      ),
    ).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>9%</span>',
    );
    expect(
      htmlOf(
        <Text inline size="small" tone="muted" widest="100%">
          12%
        </Text>,
      ),
    ).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>12%</span>',
    );
    expect(
      htmlOf(
        <Text inline size="small" tone="muted" widest="100%">
          100%
        </Text>,
      ),
    ).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>100%</span>',
    );
  });

  test('[TEXT-BUS-U12] widest, a value wider than the widest still shows whole, and the box is a line even without inline', () => {
    expect(
      htmlOf(
        <Text numeric size="small" widest="99">
          100
        </Text>,
      ),
    ).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-text tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>100</span>',
    );
  });

  test('[TEXT-BUS-U13] without widest, a number is as it was: it shrinks and cuts, with no reserve', () => {
    expect(
      htmlOf(
        <Text inline numeric size="small" tone="faint" widest={undefined}>
          12
        </Text>,
      ),
    ).toBe('<span class="min-w-0 truncate text-xs text-faint tabular-nums">12</span>');
  });

  test('[TEXT-BUS-U14] widest with align start, the number sits at the start of its box, the room left after it; with align end, to the right as by default', () => {
    expect(
      htmlOf(
        <Text align="start" inline size="small" tone="muted" widest="100%">
          9%
        </Text>,
      ),
    ).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>9%</span>',
    );
    expect(
      htmlOf(
        <Text align="start" inline size="small" tone="muted" widest="100%">
          100%
        </Text>,
      ),
    ).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>100%</span>',
    );
    expect(
      htmlOf(
        <Text align="end" inline size="small" tone="muted" widest="100%">
          9%
        </Text>,
      ),
    ).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">100%</span>9%</span>',
    );
  });

  test('[TEXT-BUS-U15] align alone, without widest, changes nothing', () => {
    expect(
      htmlOf(
        <Text align="start" inline numeric size="small" tone="faint">
          12
        </Text>,
      ),
    ).toBe('<span class="min-w-0 truncate text-xs text-faint tabular-nums">12</span>');
  });
});
