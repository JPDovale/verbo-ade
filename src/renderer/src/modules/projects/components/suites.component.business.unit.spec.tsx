import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { TestRun } from '../../../../../shared/schemas/sandbox.schema';
import { SuitesComponent } from './suites.component';

const shop = '/home/ana/loja';
const running: TestRun = {
  id: 't-t1',
  project: shop,
  source: shop,
  branch: 'main',
  commit: 'abc123',
  base: null,
  suites: ['unit', 'e2e'],
  requester: null,
  status: 'running',
  slot: 1,
  ahead: 0,
  created: '2026-11-26T12:00:00.000Z',
  started: '2026-11-26T12:00:00.000Z',
  finished: null,
  results: [{ suite: 'unit', status: 'passed', code: 0, seconds: 3.5, tail: 'ok' }],
  error: null,
};

describe('SuitesComponent', () => {
  test('[SUITES-BUS-U01] each suite is a line with how it went and how long it took; pressing it opens its part of the output', () => {
    document.documentElement.lang = 'en';
    const opened: string[] = [];
    const { container, unmount } = render(
      <SuitesComponent
        onOutput={(suite) => opened.push(suite)}
        run={{
          ...running,
          status: 'failed',
          results: [
            { suite: 'unit', status: 'passed', code: 0, seconds: 3.5, tail: 'ok' },
            { suite: 'e2e', status: 'timeout', code: null, seconds: 60, tail: 'lento' },
          ],
        }}
      />,
    );
    const view = within(container);
    expect(container.textContent).toBe('passedunit4stimed oute2e1min');
    fireEvent.click(view.getByRole('button', { name: 'Open the output of e2e (timed out)' }));
    fireEvent.click(view.getByRole('button', { name: 'Open the output of unit (passed)' }));
    expect(opened).toStrictEqual(['e2e', 'unit']);
    unmount();
  });

  test('[SUITES-BUS-U02] a suite without a result is waiting while the run goes, and did not run after it ended', () => {
    document.documentElement.lang = 'en';
    const live = render(<SuitesComponent onOutput={vi.fn()} run={running} />);
    expect(
      within(live.container).getByRole('button', { name: 'Open the output of e2e (waiting)' })
        .textContent,
    ).toBe('waitinge2e');
    live.unmount();
    const ended = render(
      <SuitesComponent onOutput={vi.fn()} run={{ ...running, status: 'cancelled' }} />,
    );
    expect(
      within(ended.container).getByRole('button', { name: 'Open the output of e2e (—)' })
        .textContent,
    ).toBe('—e2e');
    ended.unmount();
  });
});
