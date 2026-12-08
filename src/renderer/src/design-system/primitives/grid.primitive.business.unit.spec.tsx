import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Grid } from './grid.primitive';

describe('Grid', () => {
  test('[GRID-BUS-U01] lays its items in two columns of the same height', () => {
    const { container } = render(
      <Grid>
        <span>a</span>
        <span>b</span>
        <span>c</span>
      </Grid>,
    );
    expect(container.firstElementChild?.className).toBe('grid grid-cols-2 items-stretch gap-2');
    expect(container.firstElementChild?.children).toHaveLength(3);
  });

  test('[GRID-BUS-U02] fluid, lays as many columns of at least 16rem as fit', () => {
    const { container } = render(
      <Grid fluid>
        <span>a</span>
      </Grid>,
    );
    expect(container.firstElementChild?.className).toBe('grid grid-cols-cards items-stretch gap-2');
  });
});
