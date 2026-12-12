import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Limit, Occupancy } from '../hooks/use-occupancy.hook';
import { LimitsComponent } from './limits.component';

/** Um limite (`null`, sem limite) com quantos rodam e quantos esperam. */
function limited(limit: number | null, running: number, queued = 0): Limit {
  return { limit, occupancy: { running, queued } };
}

/** Os três limites; os que não vêm, sem limite e parados. */
function occupancy(
  tests: Limit,
  sandboxes: Limit = limited(null, 0),
  commands: Limit = limited(null, 0),
): Occupancy {
  return { tests, sandboxes, commands };
}

/** A cor do ícone de cada limite no botão, na ordem (testes, sandboxes, comandos). */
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

/** O em uso de um limite no botão, em HTML (0, os testes; 1, os sandboxes; 2, os comandos). */
function markOf(button: HTMLElement, index: number): string | undefined {
  return button.children[index]?.lastElementChild?.outerHTML;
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

describe('LimitsComponent', () => {
  test('[LIMITS-BUS-U01] nothing before the first reading of the limits', () => {
    const { container } = render(<LimitsComponent occupancy={null} />);
    expect(container.innerHTML).toBe('');
  });

  test('[LIMITS-BUS-U02] one compact button: for each limit, the icon and the in use of the limit; without a limit, only the in use', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <LimitsComponent occupancy={occupancy(limited(4, 2), limited(3, 0), limited(null, 1))} />,
    );
    const button = within(container).getByRole('button', {
      name: 'Machine limits: tests 2 of 4 in use, sandboxes 0 of 3 in use, commands 1 in use · No limit',
    });
    expect(button.textContent).toBe('99/42/499/30/3991');
    expect(
      Array.from(button.querySelectorAll('svg[data-icon]')).map((icon) =>
        icon.getAttribute('data-icon'),
      ),
    ).toStrictEqual(['lab', 'sandbox', 'queued']);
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
    expect(tonesOf(button)).toStrictEqual(['text-positive', 'text-positive', 'text-positive']);
  });

  test('[LIMITS-BUS-U06] below the limit the tone is ok, in the button and in the bar', () => {
    const { container, button } = opened(occupancy(limited(4, 1)));
    expect(tonesOf(button)[0]).toBe('text-positive');
    expect(metersOf(container)).toStrictEqual([['fill-positive', '25']]);
  });

  test('[LIMITS-BUS-U07] at the limit the tone is warning: the machine is full and the next one waits', () => {
    const { container, button } = opened(occupancy(limited(4, 4)));
    expect(tonesOf(button)[0]).toBe('text-accent');
    expect(metersOf(container)).toStrictEqual([['fill-accent', '100']]);
  });

  test('[LIMITS-BUS-U08] above the limit (lowered with work going on) the tone is limited, with 5 of 3 and the bar full', () => {
    const { container, view, button } = opened(occupancy(limited(3, 5)));
    expect(tonesOf(button)[0]).toBe('text-danger');
    expect(view.getByText('5 de 3 em uso').tagName).toBe('SPAN');
    expect(metersOf(container)).toStrictEqual([['fill-danger', '100']]);
  });

  test('[LIMITS-BUS-U09] an occupancy that could not be read shows only the limit, with no count, in the ok tone', () => {
    const { container, view, button } = opened(occupancy({ limit: 4, occupancy: null }));
    expect(button.textContent).toBe('99/4–/4990990');
    expect(tonesOf(button)[0]).toBe('text-positive');
    expect(view.getByText('Limite de 4').tagName).toBe('SPAN');
    expect(metersOf(container)).toStrictEqual([]);
  });

  test('[LIMITS-BUS-U10] nobody waiting, nothing is said about the queue', () => {
    const { view } = opened(occupancy(limited(4, 2, 0)));
    expect(view.queryByText('0 na fila')).toBe(null);
  });

  test('[LIMITS-BUS-U11] with some waiting, the details say how many are in the queue', () => {
    const { view } = opened(occupancy(limited(4, 4), limited(3, 3, 2)));
    expect(view.getByText('2 na fila').className).toBe('text-xs text-faint');
  });

  test('[LIMITS-BUS-U12] in Portuguese: the title, that it sums every project, and the name of each limit', () => {
    const { view, button } = opened(occupancy(limited(4, 2)));
    expect(button.getAttribute('aria-label')).toBe(
      'Limites da máquina: testes 2 de 4 em uso, sandboxes 0 em uso · Sem limite, comandos 0 em uso · Sem limite',
    );
    expect(view.getByText('Limites da máquina').tagName).toBe('SPAN');
    expect(view.getByText('somando todos os projetos').tagName).toBe('P');
    expect(
      ['Execuções de testes', 'Sandboxes no ar', 'Comandos da fila'].map(
        (name) => view.getByText(name).tagName,
      ),
    ).toStrictEqual(['SPAN', 'SPAN', 'SPAN']);
  });

  test('[LIMITS-BUS-U13] in English: the title, that it sums every project, the name of each limit and the queue', () => {
    const { view } = opened(occupancy(limited(4, 2, 1), limited(null, 1), limited(8, 0)), 'en');
    expect(view.getByText('Machine limits').tagName).toBe('SPAN');
    expect(view.getByText('summing every project').tagName).toBe('P');
    expect(
      ['Test runs', 'Sandboxes up', 'Queued commands'].map((name) => view.getByText(name).tagName),
    ).toStrictEqual(['SPAN', 'SPAN', 'SPAN']);
    expect(
      ['2 of 4 in use', '1 in use · No limit', '0 of 8 in use', '1 queued'].map(
        (said) => view.getByText(said).tagName,
      ),
    ).toStrictEqual(['SPAN', 'SPAN', 'SPAN', 'P']);
    document.documentElement.lang = 'pt';
  });

  test('[LIMITS-BUS-U14] in the button each in use keeps the width of two digits of its limit (or without a limit, of two digits), whatever the count, right after its icon', () => {
    document.documentElement.lang = 'en';
    const few = within(
      render(
        <LimitsComponent occupancy={occupancy(limited(20, 3), limited(null, 3), limited(5, 3))} />,
      ).container,
    ).getByRole('button');
    const many = within(
      render(
        <LimitsComponent
          occupancy={occupancy(limited(20, 12), limited(null, 12), limited(5, 4))}
        />,
      ).container,
    ).getByRole('button');
    expect(markOf(few, 0)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99/20</span>3/20</span>',
    );
    expect(markOf(many, 0)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99/20</span>12/20</span>',
    );
    expect(markOf(few, 1)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>3</span>',
    );
    expect(markOf(many, 1)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>12</span>',
    );
    expect(markOf(few, 2)).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99/5</span>3/5</span>',
    );
    expect(few.getAttribute('aria-label')).toBe(
      'Machine limits: tests 3 of 20 in use, sandboxes 3 in use · No limit, commands 3 of 5 in use',
    );
    document.documentElement.lang = 'pt';
  });

  test('[LIMITS-BUS-U15] in the details each use keeps the width of an in use of two digits, to the right, with or without a limit, and with no count', () => {
    const few = opened(occupancy(limited(20, 3), limited(null, 3), { limit: 4, occupancy: null }));
    expect(few.view.getByText('3 de 20 em uso').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 de 20 em uso</span>3 de 20 em uso</span>',
    );
    expect(few.view.getByText('3 em uso · Sem limite').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 em uso · Sem limite</span>3 em uso · Sem limite</span>',
    );
    expect(few.view.getByText('Limite de 4').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 de 4 em uso</span>Limite de 4</span>',
    );
    const many = opened(occupancy(limited(20, 12), limited(null, 12)));
    expect(many.view.getByText('12 de 20 em uso').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 de 20 em uso</span>12 de 20 em uso</span>',
    );
    expect(many.view.getByText('12 em uso · Sem limite').outerHTML).toBe(
      '<span class="inline-block shrink-0 text-right whitespace-nowrap text-xs text-muted tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99 em uso · Sem limite</span>12 em uso · Sem limite</span>',
    );
  });
});
