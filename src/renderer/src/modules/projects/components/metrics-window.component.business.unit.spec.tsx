import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { MetricsWindowComponent } from './metrics-window.component';

/** As métricas de um projeto sem tarefas, como o servidor as apura. */
const EMPTY = {
  overview: { total: 0, verdicts: [], acceptance: null, medianMs: null },
  days: [],
  weeks: { top: 0, points: [] },
  interactions: { opened: 0, top: 0, pulls: [] },
  agents: [],
  history: { total: 0, longest: 1, tasks: [] },
};

describe('MetricsWindowComponent', () => {
  test('[METRIC-BUS-U01] identifies the selected project and displays its empty report', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok(EMPTY)));
    const { container, unmount } = render(
      <MetricsWindowComponent
        close={<button type="button">Close</button>}
        project="/projects/loja"
      />,
    );
    const view = within(container);
    expect(view.getByText('Metrics for loja').textContent).toBe('Metrics for loja');
    expect(
      (await view.findByText('No completed tasks recorded for this project yet.')).tagName,
    ).toBe('P');
    unmount();
  });
});
