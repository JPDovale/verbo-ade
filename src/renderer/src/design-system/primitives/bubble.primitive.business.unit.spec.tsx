import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Bubble } from './bubble.primitive';

const BASE = 'text-sm break-words whitespace-pre-wrap';

describe('Bubble', () => {
  test('[BUBBLE-BUS-U01] a message of the person sits on the right, in a block, keeping its line breaks', () => {
    const { container } = render(<Bubble variant="user">{'Linha 1\nLinha 2'}</Bubble>);
    expect(container.innerHTML).toBe(
      `<div class="${BASE} max-w-md self-end rounded-xl bg-surface px-3 py-2 text-text">Linha 1\nLinha 2</div>`,
    );
  });

  test('[BUBBLE-BUS-U02] the assistant, its reasoning and an error each have their own look', () => {
    const classes = (['assistant', 'reasoning', 'error'] as const).map(
      (variant) =>
        render(<Bubble variant={variant}>x</Bubble>).container.firstElementChild?.className,
    );
    expect(classes).toStrictEqual([
      `${BASE} text-text`,
      `${BASE} border-l border-line pl-3 text-faint italic`,
      `${BASE} text-danger`,
    ]);
  });
});
