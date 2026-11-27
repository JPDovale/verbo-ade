import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Grid } from './grid.primitive';

describe('Grid', () => {
  test('[GRID-BUS-U01] lays the items in a grid with as many columns as the width allows', () => {
    const { container } = render(
      <Grid>
        <span>um</span>
        <span>dois</span>
      </Grid>,
    );
    expect(container.innerHTML).toBe(
      '<div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4"><span>um</span><span>dois</span></div>',
    );
  });
});
