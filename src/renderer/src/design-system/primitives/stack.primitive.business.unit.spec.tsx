import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Stack } from './stack.primitive';

/** A classe que a Stack dá ao seu contêiner. */
function classOf(stack: ReactElement): string | undefined {
  return render(stack).container.querySelector('div')?.className;
}

describe('Stack', () => {
  test('[STACK-BUS-U01] stacks the children in a centred column with a medium gap by default', () => {
    const { container } = render(
      <Stack>
        <span>um</span>
        <span>dois</span>
      </Stack>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex flex-col gap-4 items-center"><span>um</span><span>dois</span></div>',
    );
  });

  test('[STACK-BUS-U02] lays the children in a column or in a row', () => {
    expect(classOf(<Stack direction="column">x</Stack>)).toBe('flex flex-col gap-4 items-center');
    expect(classOf(<Stack direction="row">x</Stack>)).toBe('flex flex-row gap-4 items-center');
  });

  test('[STACK-BUS-U03] spaces the children by the gap of the scale', () => {
    expect(classOf(<Stack gap="none">x</Stack>)).toBe('flex flex-col gap-0 items-center');
    expect(classOf(<Stack gap="hair">x</Stack>)).toBe('flex flex-col gap-0.5 items-center');
    expect(classOf(<Stack gap="tiny">x</Stack>)).toBe('flex flex-col gap-1 items-center');
    expect(classOf(<Stack gap="small">x</Stack>)).toBe('flex flex-col gap-2 items-center');
    expect(classOf(<Stack gap="medium">x</Stack>)).toBe('flex flex-col gap-4 items-center');
    expect(classOf(<Stack gap="large">x</Stack>)).toBe('flex flex-col gap-8 items-center');
  });

  test('[STACK-BUS-U04] aligns the children at the start, the centre, the end or stretched', () => {
    expect(classOf(<Stack align="start">x</Stack>)).toBe('flex flex-col gap-4 items-start');
    expect(classOf(<Stack align="center">x</Stack>)).toBe('flex flex-col gap-4 items-center');
    expect(classOf(<Stack align="end">x</Stack>)).toBe('flex flex-col gap-4 items-end');
    expect(classOf(<Stack align="stretch">x</Stack>)).toBe('flex flex-col gap-4 items-stretch');
  });

  test('[STACK-BUS-U05] combines direction, gap and alignment', () => {
    expect(
      classOf(
        <Stack align="end" direction="row" gap="large">
          x
        </Stack>,
      ),
    ).toBe('flex flex-row gap-8 items-end');
  });

  test('[STACK-BUS-U06] fill takes the width left in the row', () => {
    expect(classOf(<Stack fill>um</Stack>)).toBe('flex flex-col gap-4 items-center min-w-0 flex-1');
  });

  test('[STACK-BUS-U07] divided draws a line between the stacked children, in the middle of the gap', () => {
    expect(
      classOf(
        <Stack divided gap="small">
          um
        </Stack>,
      ),
    ).toBe('flex flex-col gap-2 items-center divide-y divide-line *:not-last:pb-2');
    expect(classOf(<Stack gap="small">um</Stack>)).toBe('flex flex-col gap-2 items-center');
  });

  test('[STACK-BUS-U08] shrink lets it get narrower than its children, without growing', () => {
    expect(
      classOf(
        <Stack direction="row" gap="small" shrink>
          um
        </Stack>,
      ),
    ).toBe('flex flex-row gap-2 items-center min-w-0');
  });
});
