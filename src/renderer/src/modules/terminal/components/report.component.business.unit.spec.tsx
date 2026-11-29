import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { ReportComponent } from './report.component';

/** A saída de uma execução: duas baterias, cada uma anunciada. */
const LINES = Array.from({ length: 40 }, (_, at) => `linha ${String(at)}`).join('\n');
const TEXT = `▸ unit: pnpm test\n${LINES}\n▸ e2e: pnpm e2e\n${LINES}\n`;

describe('ReportComponent', () => {
  test('[CREPOR-BUS-U01] the whole output of the run in a terminal, with a tab for it and for each suite, on the one asked', async () => {
    document.documentElement.lang = 'en';
    const inputs: unknown[] = [];
    window.verbo = bridgeOf(verboContracts, (_channel, input) => {
      inputs.push(input);
      return Promise.resolve(ok({ text: TEXT }));
    });
    const { container, unmount } = render(
      <ReportComponent onHide={() => {}} run="r1" suite="e2e" suites={['unit', 'e2e']} />,
    );
    const view = within(container);
    expect(view.getByRole('region', { name: 'Tests · r1' }).tagName).toBe('SECTION');
    expect(view.getByRole('button', { name: 'e2e' }).getAttribute('aria-current')).toBe('page');
    // Este ambiente não rola a tela: a parte da bateria no topo é conferida num navegador.
    await waitFor(() => expect(inputs[0]).toStrictEqual({ id: 'r1', colored: true }));
    fireEvent.click(view.getByRole('button', { name: 'unit' }));
    expect(view.getByRole('button', { name: 'unit' }).getAttribute('aria-current')).toBe('page');
    expect(view.getByRole('region', { name: 'Test output' }).tagName).toBe('SECTION');
    unmount();
  });
});
