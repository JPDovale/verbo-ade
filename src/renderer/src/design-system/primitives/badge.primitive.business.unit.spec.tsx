import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Badge } from './badge.primitive';

/** O HTML que o Badge produz. */
function htmlOf(badge: ReactElement): string {
  return render(badge).container.innerHTML;
}

const BASE = 'shrink-0 rounded border px-1.5 text-xs leading-5';

describe('Badge', () => {
  test('[BADGE-BUS-U01] is a short tag in the neutral tone by default', () => {
    expect(htmlOf(<Badge>Claude</Badge>)).toBe(
      `<span class="${BASE} border-line text-muted">Claude</span>`,
    );
  });

  test('[BADGE-BUS-U02] takes the neutral, positive, warning or danger tone of the theme', () => {
    expect(htmlOf(<Badge tone="neutral">a</Badge>)).toBe(
      `<span class="${BASE} border-line text-muted">a</span>`,
    );
    expect(htmlOf(<Badge tone="positive">a</Badge>)).toBe(
      `<span class="${BASE} border-positive text-positive">a</span>`,
    );
    expect(htmlOf(<Badge tone="warning">a</Badge>)).toBe(
      `<span class="${BASE} border-accent text-accent">a</span>`,
    );
    expect(htmlOf(<Badge tone="danger">a</Badge>)).toBe(
      `<span class="${BASE} border-danger text-danger">a</span>`,
    );
  });
});
