import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { MachineJob } from '../../../../../shared/schemas/remote.schema';
import { LimitComponent } from './limit.component';

/** Um limite (`null`, sem limite) com quantos rodam e quantos esperam. */
function limited(limit: number | null, running: number, queued = 0): MachineJob {
  return { limit, occupancy: { running, queued } };
}

/** O ícone de cada marca: o nome e a cor. */
function iconsOf(root: HTMLElement): (string | null)[][] {
  return Array.from(root.querySelectorAll('svg[data-icon]'), (icon) => [
    icon.getAttribute('data-icon'),
    icon.classList.item(icon.classList.length - 1),
  ]);
}

/** As barras dos detalhes: a cor e o quanto enchem. */
function metersOf(root: HTMLElement): (string | null)[][] {
  return Array.from(root.querySelectorAll('svg[viewBox="0 0 100 4"] rect:last-child'), (bar) => [
    bar.getAttribute('class'),
    bar.getAttribute('width'),
  ]);
}

describe('LimitComponent', () => {
  test('[LIMI0-BUS-U01] in the bar, the icon of each limit in its tone and the in use of the limit, in the width of two digits', () => {
    const tests = render(<LimitComponent kind="tests" limit={limited(2, 1)} />).container;
    const sandboxes = render(<LimitComponent kind="sandboxes" limit={limited(2, 2)} />).container;
    const commands = render(<LimitComponent kind="commands" limit={limited(3, 5)} />).container;
    expect([tests, sandboxes, commands].map((root) => iconsOf(root)[0])).toStrictEqual([
      ['lab', 'text-positive'],
      ['sandbox', 'text-accent'],
      ['queued', 'text-danger'],
    ]);
    expect(tests.textContent).toBe('99/21/2');
  });

  test('[LIMI0-BUS-U02] in the bar without the maximum (a shrunk frame), or without a limit, only the in use; a count not read is a dash', () => {
    document.documentElement.lang = 'en';
    const shrunk = render(<LimitComponent kind="tests" limit={limited(2, 1)} max={false} />);
    const loose = render(<LimitComponent kind="sandboxes" limit={limited(null, 3)} />);
    const unread = render(<LimitComponent kind="tests" limit={{ limit: 4, occupancy: null }} />);
    expect(shrunk.container.textContent).toBe('991');
    expect(loose.container.textContent).toBe('993');
    expect(unread.container.textContent).toBe('99/4–/4');
  });

  test('[LIMI0-BUS-U03] in the details, the name, the use in the width of two digits, the bar in the tone of the limit and how many wait', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <LimitComponent kind="sandboxes" limit={limited(4, 3, 2)} place="details" />,
    );
    const view = within(container);
    expect(view.getByText('Sandboxes no ar').tagName).toBe('SPAN');
    expect(view.getByText('3 de 4 em uso').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 de 4 em uso</span>3 de 4 em uso</span>',
    );
    expect(metersOf(container)).toStrictEqual([['fill-positive', '75']]);
    expect(view.getByText('2 na fila').className).toBe('text-xs text-faint');
    document.documentElement.lang = 'en';
  });

  test('[LIMI0-BUS-U04] in the details without a limit, the in use and that there is no limit, with no bar and no queue', () => {
    document.documentElement.lang = 'pt';
    const { container } = render(
      <LimitComponent kind="sandboxes" limit={limited(null, 0)} place="details" />,
    );
    const view = within(container);
    expect(view.getByText('0 em uso · Sem limite').tagName).toBe('SPAN');
    expect(metersOf(container)).toStrictEqual([]);
    expect(view.queryByText('0 na fila')).toBe(null);
    document.documentElement.lang = 'en';
  });

  test('[LIMI0-BUS-U05] in the bar, a limit not read shows a dash in place of the maximum, in the ok tone, with or without a count', () => {
    document.documentElement.lang = 'en';
    const counted = render(
      <LimitComponent kind="tests" limit={{ occupancy: { running: 5, queued: 0 } }} />,
    ).container;
    const unread = render(
      <LimitComponent kind="sandboxes" limit={{ occupancy: null }} />,
    ).container;
    expect([counted, unread].map((root) => iconsOf(root)[0])).toStrictEqual([
      ['lab', 'text-positive'],
      ['sandbox', 'text-positive'],
    ]);
    expect(counted.textContent).toBe('99/–5/–');
    expect(unread.textContent).toBe('99/––/–');
  });

  test('[LIMI0-BUS-U06] in the details, a limit not read is unknown, with the in use when there is a count, and no bar', () => {
    document.documentElement.lang = 'pt';
    const counted = render(
      <LimitComponent
        kind="tests"
        limit={{ occupancy: { running: 1, queued: 0 } }}
        place="details"
      />,
    ).container;
    const unread = render(
      <LimitComponent kind="sandboxes" limit={{ occupancy: null }} place="details" />,
    ).container;
    expect(within(counted).getByText('1 de – em uso').tagName).toBe('SPAN');
    expect(within(unread).getByText('Limite desconhecido').tagName).toBe('SPAN');
    expect([metersOf(counted), metersOf(unread)]).toStrictEqual([[], []]);
    document.documentElement.lang = 'en';
  });
});
