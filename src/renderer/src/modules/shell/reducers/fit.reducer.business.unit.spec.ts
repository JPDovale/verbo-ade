import { describe, expect, test } from 'vitest';
import { fitReducer, type FitAction, type FitState } from './fit.reducer';

/** Antes de medir e sem máquinas, como o app começa. */
const EMPTY: FitState = { step: 'full', room: 0, machines: [], widths: {} };

/** As duas máquinas, pelo id e pelo nome, na ordem. */
const PAIR = [
  { id: 'local', name: 'notebook' },
  { id: 'fazenda', name: 'Fazenda' },
] as const;

/** As duas e mais uma. */
const THREE = [...PAIR, { id: 'nuvem', name: 'Nuvem' }];

/** Quatro máquinas: mais do que ganham um quadro cada. */
const FOUR = [...THREE, { id: 'porao', name: 'Porão' }];

/** A lista de máquinas dada, pelo id e pelo nome. */
function listed(machines: readonly { readonly id: string; readonly name: string }[]): FitAction {
  return { type: 'machines', machines };
}

/** Antes de medir, com duas máquinas. */
const TWO: FitState = fitReducer(EMPTY, listed(PAIR));

/** Uma medida: a largura que há e a natural dos quadros no passo de agora. */
function measured(room: number, width: number): FitAction {
  return { type: 'measured', room, width };
}

/**
 * Os quadros medidos em cada passo, com pouco espaço: inteiros 700, sem os nomes 600, sem os
 * máximos 550 e sem o disco 500.
 */
const KNOWN: FitState = [
  measured(450, 700),
  measured(450, 600),
  measured(450, 550),
  measured(450, 500),
].reduce(fitReducer, TWO);

describe('fitReducer', () => {
  test('[FIT0-BUS-U01] with room to spare, everything shows', () => {
    expect(fitReducer(TWO, measured(900, 700))).toStrictEqual({
      step: 'full',
      room: 900,
      machines: PAIR,
      widths: { full: 700 },
    });
  });

  test('[FIT0-BUS-U02] each step that does not fit gives way to the next, measured in turn, until the popover', () => {
    expect(KNOWN).toStrictEqual({
      step: 'crowded',
      room: 450,
      machines: PAIR,
      widths: { full: 700, nameless: 600, countless: 550, diskless: 500 },
    });
  });

  test('[FIT0-BUS-U03] just below the width of each step, the next step, in order: the names, the maxima, the disk, and only then the popover', () => {
    expect(
      [700, 699, 599, 549, 499].map((room) => fitReducer(KNOWN, measured(room, 500)).step),
    ).toStrictEqual(['full', 'nameless', 'countless', 'diskless', 'crowded']);
  });

  test('[FIT0-BUS-U04] with more than three machines, the ones out of focus always go to the popover, even with room', () => {
    const many = fitReducer(TWO, listed(FOUR));
    expect(many.step).toBe('crowded');
    expect(fitReducer(many, measured(5000, 300)).step).toBe('crowded');
  });

  test('[FIT0-BUS-U05] with no width, or before any measure, nothing hides', () => {
    expect(TWO.step).toBe('full');
    expect(fitReducer(KNOWN, measured(0, 500)).step).toBe('full');
  });

  test('[FIT0-BUS-U06] a step whose width changes moves the others by as much; new machines forget the widths', () => {
    const grown = fitReducer(fitReducer(KNOWN, measured(540, 500)), measured(540, 520));
    expect(grown).toStrictEqual({
      step: 'diskless',
      room: 540,
      machines: PAIR,
      widths: { full: 720, nameless: 620, countless: 570, diskless: 520 },
    });
    expect(fitReducer(grown, listed(THREE))).toStrictEqual({
      step: 'full',
      room: 540,
      machines: THREE,
      widths: {},
    });
  });

  test('[FIT0-BUS-U07] the same machines with the same names, in the same order, give back the same state: the step and the widths of before, even after the measures', () => {
    const shrunk = fitReducer(KNOWN, measured(540, 500));
    const again = fitReducer(
      shrunk,
      listed([
        { id: 'local', name: 'notebook' },
        { id: 'fazenda', name: 'Fazenda' },
      ]),
    );
    expect(again).toBe(shrunk);
    expect(again.step).toBe('diskless');
    expect(again.widths).toStrictEqual({ full: 700, nameless: 600, countless: 550, diskless: 500 });
  });

  test('[FIT0-BUS-U08] a name changed, one machine more, one less or another order forget the widths: back to everything shown, with the room there was', () => {
    const lists = [
      [
        { id: 'local', name: 'notebook' },
        { id: 'fazenda', name: 'Fazenda de build' },
      ],
      THREE,
      [{ id: 'local', name: 'notebook' }],
      [
        { id: 'fazenda', name: 'Fazenda' },
        { id: 'local', name: 'notebook' },
      ],
    ];
    expect(lists.map((machines) => fitReducer(KNOWN, listed(machines)))).toStrictEqual(
      lists.map((machines) => ({ step: 'full', room: 450, machines, widths: {} })),
    );
  });

  test('[FIT0-BUS-U09] an empty list before any machine changes nothing, and going from one machine to four sends the ones out of focus to the popover', () => {
    expect(fitReducer(EMPTY, listed([]))).toBe(EMPTY);
    const one = fitReducer(fitReducer(EMPTY, listed([PAIR[0]])), measured(450, 300));
    expect(one.step).toBe('full');
    expect(fitReducer(one, listed(FOUR))).toStrictEqual({
      step: 'crowded',
      room: 450,
      machines: FOUR,
      widths: {},
    });
  });

  test('[FIT0-BUS-U10] a measure with no frames (the area that left the screen on a machine switch) changes nothing: the step and the widths stay', () => {
    const shrunk = fitReducer(KNOWN, measured(540, 500));
    expect(fitReducer(shrunk, measured(0, 0))).toBe(shrunk);
    expect(fitReducer(shrunk, measured(540, 0))).toBe(shrunk);
    expect(shrunk.step).toBe('diskless');
  });
});
