import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { MetricsWindowComponent } from './metrics-window.component';

describe('MetricsWindowComponent', () => {
  test('[METRIC-BUS-U01] identifies the selected project and displays its empty report', async () => {
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ summary: {}, tasks: [] })));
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
