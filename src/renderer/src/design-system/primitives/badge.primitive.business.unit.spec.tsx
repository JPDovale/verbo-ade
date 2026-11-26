import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Badge } from './badge.primitive';

/** O HTML que o Badge produz. */
function htmlOf(badge: ReactElement): string {
  return render(badge).container.innerHTML;
}

describe('Badge', () => {
  test('[BADGE-BUS-U01] is a short pill in the neutral tone by default', () => {
    expect(htmlOf(<Badge>Claude</Badge>)).toBe(
      '<span class="rounded-full border px-2 py-0.5 text-xs font-semibold border-border text-muted">Claude</span>',
    );
  });

  test('[BADGE-BUS-U02] takes the neutral, success, warning or danger tone of the theme', () => {
    expect(htmlOf(<Badge tone="neutral">a</Badge>)).toBe(
      '<span class="rounded-full border px-2 py-0.5 text-xs font-semibold border-border text-muted">a</span>',
    );
    expect(htmlOf(<Badge tone="success">a</Badge>)).toBe(
      '<span class="rounded-full border px-2 py-0.5 text-xs font-semibold border-success text-success">a</span>',
    );
    expect(htmlOf(<Badge tone="warning">a</Badge>)).toBe(
      '<span class="rounded-full border px-2 py-0.5 text-xs font-semibold border-warning text-warning">a</span>',
    );
    expect(htmlOf(<Badge tone="danger">a</Badge>)).toBe(
      '<span class="rounded-full border px-2 py-0.5 text-xs font-semibold border-danger text-danger">a</span>',
    );
  });
});
