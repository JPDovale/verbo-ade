import { describe, expect, test } from 'vitest';
import { fitReducer, type FitAction, type FitState } from './fit.reducer';

/** Antes de medir, com duas máquinas. */
const TWO: FitState = fitReducer(
  { step: 'full', room: 0, machines: 0, widths: {} },
  { type: 'machines', count: 2 },
);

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
      machines: 2,
      widths: { full: 700 },
    });
  });

  test('[FIT0-BUS-U02] each step that does not fit gives way to the next, measured in turn, until the popover', () => {
    expect(KNOWN).toStrictEqual({
      step: 'crowded',
      room: 450,
      machines: 2,
      widths: { full: 700, nameless: 600, countless: 550, diskless: 500 },
    });
  });

  test('[FIT0-BUS-U03] just below the width of each step, the next step, in order: the names, the maxima, the disk, and only then the popover', () => {
    expect(
      [700, 699, 599, 549, 499].map((room) => fitReducer(KNOWN, measured(room, 500)).step),
    ).toStrictEqual(['full', 'nameless', 'countless', 'diskless', 'crowded']);
  });

  test('[FIT0-BUS-U04] with more than three machines, the ones out of focus always go to the popover, even with room', () => {
    const many = fitReducer(TWO, { type: 'machines', count: 4 });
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
      machines: 2,
      widths: { full: 720, nameless: 620, countless: 570, diskless: 520 },
    });
    expect(fitReducer(grown, { type: 'machines', count: 3 })).toStrictEqual({
      step: 'full',
      room: 540,
      machines: 3,
      widths: {},
    });
  });
});
