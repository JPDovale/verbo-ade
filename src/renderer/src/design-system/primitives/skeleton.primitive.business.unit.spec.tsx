import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Skeleton } from './skeleton.primitive';

/** O HTML que o Skeleton produz. */
function htmlOf(skeleton: ReactElement): string {
  return render(skeleton).container.innerHTML;
}

/** Uma linha do esboço, com as larguras do título e da linha de baixo. */
function rowHtml(title: string, detail: string): string {
  return (
    '<span class="flex h-14 shrink-0 items-center gap-3 px-2.5">' +
    '<span class="flex size-10 shrink-0 items-center justify-center"><span class="size-8 rounded-full bg-line"></span></span>' +
    '<span class="flex min-w-0 flex-col gap-2">' +
    `<span class="h-3 rounded-full bg-line ${title}"></span>` +
    `<span class="h-2 rounded-full bg-line ${detail}"></span>` +
    '</span></span>'
  );
}

const HEADING =
  '<span class="flex h-8 items-center px-2.5"><span class="h-2.5 w-24 rounded-full bg-line"></span></span>';

describe('Skeleton', () => {
  test('[SKELET-BUS-U01] is rows the size of a chat in the sidebar, pulsing, hidden from assistive technology', () => {
    expect(htmlOf(<Skeleton rows={2} />)).toBe(
      '<span aria-hidden="true" class="flex flex-col motion-safe:animate-pulse gap-1">' +
        rowHtml('w-40', 'w-24') +
        rowHtml('w-28', 'w-32') +
        '</span>',
    );
  });

  test('[SKELET-BUS-U02] with a heading, it is a whole group: the line of its name above its rows, in the spacing of a group', () => {
    expect(htmlOf(<Skeleton heading rows={1} />)).toBe(
      '<span aria-hidden="true" class="flex flex-col motion-safe:animate-pulse gap-2 px-2 py-1.5">' +
        HEADING +
        `<span class="flex flex-col gap-1">${rowHtml('w-40', 'w-24')}</span>` +
        '</span>',
    );
  });

  test('[SKELET-BUS-U03] the widths go round in a cycle, so the rows do not look like a grid', () => {
    const { container } = render(<Skeleton rows={6} />);
    const titles = [...container.querySelectorAll('.h-3')].map((line) => line.className);
    expect(titles).toStrictEqual([
      'h-3 rounded-full bg-line w-40',
      'h-3 rounded-full bg-line w-28',
      'h-3 rounded-full bg-line w-48',
      'h-3 rounded-full bg-line w-32',
      'h-3 rounded-full bg-line w-44',
      'h-3 rounded-full bg-line w-40',
    ]);
  });
});
