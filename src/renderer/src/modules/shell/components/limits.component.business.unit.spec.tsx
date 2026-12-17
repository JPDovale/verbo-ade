import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Limit, Occupancy } from '../hooks/use-occupancy.hook';
import { LimitsComponent } from './limits.component';

/** Um limite (`null`, sem limite) com quantos rodam e quantos esperam. */
function limited(limit: number | null, running: number, queued = 0): Limit {
  return { limit, occupancy: { running, queued } };
}

/**
 * Os limites, com o dos comandos dado; os testes e os sandboxes ocupados (eles ficam no quadro de
 * cada máquina, nunca aqui).
 */
function occupancy(commands: Limit): Occupancy {
  return { tests: limited(4, 7, 1), sandboxes: limited(3, 6, 2), commands };
}

/** A cor do ícone de cada limite no botão, na ordem. */
function tonesOf(button: HTMLElement): (string | null)[] {
  return Array.from(button.querySelectorAll('svg[data-icon]')).map((icon) =>
    icon.classList.item(icon.classList.length - 1),
  );
}

/** As barras dos detalhes, na ordem: a cor e o quanto enchem. */
function metersOf(root: HTMLElement): (string | null)[][] {
  return Array.from(root.querySelectorAll('svg[viewBox="0 0 100 4"] rect:last-child')).map(
    (bar) => [bar.getAttribute('class'), bar.getAttribute('width')],
  );
}

/** O em uso dos comandos no botão, em HTML. */
function markOf(button: HTMLElement): string | undefined {
  return button.children[0]?.lastElementChild?.outerHTML;
}

/** O item, aberto (os detalhes em cima), no idioma dado. */
function opened(value: Occupancy, language: 'pt' | 'en' = 'pt') {
  document.documentElement.lang = language;
  const { container } = render(<LimitsComponent occupancy={value} />);
  const view = within(container);
  const button = view.getByRole('button');
  fireEvent.click(button);
  return { container, view, button };
}

/** O botão do item, fechado, em inglês. */
function buttonOf(commands: Limit): HTMLElement {
  document.documentElement.lang = 'en';
  const { container } = render(<LimitsComponent occupancy={occupancy(commands)} />);
  return within(container).getByRole('button');
}

describe('LimitsComponent', () => {
  test('[LIMITS-BUS-U01] nothing before the first reading of the limits', () => {
    const { container } = render(<LimitsComponent occupancy={null} />);
    expect(container.innerHTML).toBe('');
  });

  test('[LIMITS-BUS-U02] one compact button with only the commands, never the tests nor the sandboxes: the icon and the in use of the limit', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<LimitsComponent occupancy={occupancy(limited(4, 1))} />);
    const button = within(container).getByRole('button', {
      name: 'Machine limits: commands 1 of 4 in use',
    });
    expect(button.textContent).toBe('99/41/4');
    expect(
      Array.from(button.querySelectorAll('svg[data-icon]')).map((icon) =>
        icon.getAttribute('data-icon'),
      ),
    ).toStrictEqual(['queued']);
  });

  test('[LIMITS-BUS-U03] with a limit, the details say how many of how many are in use, with the bar', () => {
    const { container, view } = opened(occupancy(limited(4, 2)));
    expect(view.getByText('2 de 4 em uso').className).toBe(
      'inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums',
    );
    expect(metersOf(container)).toStrictEqual([['fill-positive', '50']]);
  });

  test('[LIMITS-BUS-U04] without a limit, the details say the in use and that there is no limit, with no bar', () => {
    const { container, view } = opened(occupancy(limited(null, 3)));
    expect(view.getByText('3 em uso · Sem limite').tagName).toBe('SPAN');
    expect(metersOf(container)).toStrictEqual([]);
  });

  test('[LIMITS-BUS-U05] without a limit the tone is ok, whatever the use', () => {
    const { button } = opened(occupancy(limited(null, 9)));
    expect(tonesOf(button)).toStrictEqual(['text-positive']);
  });

  test('[LIMITS-BUS-U06] below the limit the tone is ok, in the button and in the bar', () => {
    const { container, button } = opened(occupancy(limited(4, 1)));
    expect(tonesOf(button)).toStrictEqual(['text-positive']);
    expect(metersOf(container)).toStrictEqual([['fill-positive', '25']]);
  });

  test('[LIMITS-BUS-U07] at the limit the tone is warning: the machine is full and the next one waits', () => {
    const { container, button } = opened(occupancy(limited(4, 4)));
    expect(tonesOf(button)).toStrictEqual(['text-accent']);
    expect(metersOf(container)).toStrictEqual([['fill-accent', '100']]);
  });

  test('[LIMITS-BUS-U08] above the limit (lowered with work going on) the tone is limited, with 5 of 3 and the bar full', () => {
    const { container, view, button } = opened(occupancy(limited(3, 5)));
    expect(tonesOf(button)).toStrictEqual(['text-danger']);
    expect(view.getByText('5 de 3 em uso').tagName).toBe('SPAN');
    expect(metersOf(container)).toStrictEqual([['fill-danger', '100']]);
  });

  test('[LIMITS-BUS-U09] an occupancy that could not be read shows only the limit, with no count, in the ok tone', () => {
    const { container, view, button } = opened(occupancy({ limit: 4, occupancy: null }));
    expect(button.textContent).toBe('99/4–/4');
    expect(tonesOf(button)).toStrictEqual(['text-positive']);
    expect(view.getByText('Limite de 4').tagName).toBe('SPAN');
    expect(metersOf(container)).toStrictEqual([]);
  });

  test('[LIMITS-BUS-U10] nobody waiting, nothing is said about the queue', () => {
    const { view } = opened(occupancy(limited(4, 2, 0)));
    expect(view.queryByText('0 na fila')).toBe(null);
  });

  test('[LIMITS-BUS-U11] with some waiting, the details say how many are in the queue', () => {
    const { view } = opened(occupancy(limited(3, 3, 2)));
    expect(view.getByText('2 na fila').className).toBe('text-xs text-faint');
  });

  test('[LIMITS-BUS-U12] in Portuguese: the title, that it sums every project, and the name of the commands, never the tests nor the sandboxes', () => {
    const { view, button } = opened(occupancy(limited(4, 2)));
    expect(button.getAttribute('aria-label')).toBe('Limites da máquina: comandos 2 de 4 em uso');
    expect(view.getByText('Limites da máquina').tagName).toBe('SPAN');
    expect(view.getByText('somando todos os projetos').tagName).toBe('P');
    expect(view.getByText('Comandos da fila').tagName).toBe('SPAN');
    expect([
      view.queryByText('Execuções de testes'),
      view.queryByText('Sandboxes no ar'),
    ]).toStrictEqual([null, null]);
  });

  test('[LIMITS-BUS-U13] in English: the title, that it sums every project, the name of the commands and the queue', () => {
    const { view } = opened(occupancy(limited(8, 2, 1)), 'en');
    expect(view.getByText('Machine limits').tagName).toBe('SPAN');
    expect(view.getByText('summing every project').tagName).toBe('P');
    expect(view.getByText('Queued commands').tagName).toBe('SPAN');
    expect(['2 of 8 in use', '1 queued'].map((said) => view.getByText(said).tagName)).toStrictEqual(
      ['SPAN', 'P'],
    );
    expect([view.queryByText('Test runs'), view.queryByText('Sandboxes up')]).toStrictEqual([
      null,
      null,
    ]);
    document.documentElement.lang = 'pt';
  });

  test('[LIMITS-BUS-U14] in the button the in use keeps the width of two digits of its limit (or without a limit, of two digits), whatever the count, right after its icon', () => {
    const few = buttonOf(limited(20, 3));
    const many = buttonOf(limited(20, 12));
    const loose = buttonOf(limited(null, 3));
    const crowded = buttonOf(limited(null, 12));
    const small = buttonOf(limited(5, 3));
    expect(markOf(few)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99/20</span>3/20</span>',
    );
    expect(markOf(many)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99/20</span>12/20</span>',
    );
    expect(markOf(loose)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>3</span>',
    );
    expect(markOf(crowded)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>12</span>',
    );
    expect(markOf(small)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99/5</span>3/5</span>',
    );
    expect(loose.getAttribute('aria-label')).toBe('Machine limits: commands 3 in use · No limit');
    document.documentElement.lang = 'pt';
  });

  test('[LIMITS-BUS-U15] in the details the use keeps the width of an in use of two digits, to the right, with or without a limit, and with no count', () => {
    const few = opened(occupancy(limited(20, 3)));
    const loose = opened(occupancy(limited(null, 3)));
    const unread = opened(occupancy({ limit: 4, occupancy: null }));
    const many = opened(occupancy(limited(20, 12)));
    const crowded = opened(occupancy(limited(null, 12)));
    expect(few.view.getByText('3 de 20 em uso').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 de 20 em uso</span>3 de 20 em uso</span>',
    );
    expect(loose.view.getByText('3 em uso · Sem limite').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 em uso · Sem limite</span>3 em uso · Sem limite</span>',
    );
    expect(unread.view.getByText('Limite de 4').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 de 4 em uso</span>Limite de 4</span>',
    );
    expect(many.view.getByText('12 de 20 em uso').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 de 20 em uso</span>12 de 20 em uso</span>',
    );
    expect(crowded.view.getByText('12 em uso · Sem limite').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 em uso · Sem limite</span>12 em uso · Sem limite</span>',
    );
  });
});
