import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Row } from './row.primitive';

describe('Row', () => {
  test('[ROW-BUS-U01] lays the items side by side, centred in the height of the row', () => {
    const { container } = render(
      <Row>
        <span>um</span>
        <span>dois</span>
      </Row>,
    );
    expect(container.innerHTML).toBe(
      '<div class="flex min-h-11 flex-wrap items-center gap-2.5 px-3 py-1.5"><span>um</span><span>dois</span></div>',
    );
  });
});
