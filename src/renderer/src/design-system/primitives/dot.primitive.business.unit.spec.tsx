import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Dot } from './dot.primitive';

/** O HTML que o Dot produz. */
function htmlOf(dot: ReactElement): string {
  return render(dot).container.innerHTML;
}

/** O ponto no tom dado, com o nome (e a dica) `label`. */
function dotHtml(label: string, tone: string): string {
  return (
    `<svg aria-label="${label}" class="size-2 shrink-0 fill-current ${tone}" role="img" viewBox="0 0 8 8">` +
    `<title>${label}</title><circle cx="4" cy="4" r="4"></circle></svg>`
  );
}

describe('Dot', () => {
  test('[DOT-BUS-U01] is a small round image named by the state it shows, also as the tooltip', () => {
    expect(htmlOf(<Dot label="Conectada" tone="positive" />)).toBe(
      dotHtml('Conectada', 'text-positive'),
    );
  });

  test('[DOT-BUS-U02] takes the danger tone, or the pending one that pulses', () => {
    expect(htmlOf(<Dot label="Fora" tone="danger" />)).toBe(dotHtml('Fora', 'text-danger'));
    expect(htmlOf(<Dot label="Verificando" tone="pending" />)).toBe(
      dotHtml('Verificando', 'animate-pulse text-faint'),
    );
  });

  test('[DOT-BUS-U03] takes the idle tone, faint and still, for something stopped', () => {
    expect(htmlOf(<Dot label="Parado" tone="idle" />)).toBe(dotHtml('Parado', 'text-faint'));
  });
});
