import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { PanelComponent } from './panel.component';

/** A ponte de verdade, com o processo principal respondendo por canal. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.imago = bridgeOf(imagoContracts, (channel) => Promise.resolve(answers[channel]));
}

/** As páginas da barra como quem usa o app as vê: o nome e se é a aberta. */
function pagesOf(container: HTMLElement) {
  const bar = within(container).getByRole('navigation', { name: 'Configurações' });
  return Array.from(bar.querySelectorAll('button')).map((button) => ({
    label: button.textContent,
    current: button.getAttribute('aria-current'),
  }));
}

/** As partes da página aberta, na ordem: o texto de cada uma. */
function pageOf(container: HTMLElement) {
  const column = within(container).getByRole('main').firstElementChild;
  return Array.from(column?.children ?? []).map((part) => part.textContent);
}

const answers = {
  'connections:list': ok({ connections: [] }),
  'system:versions': ok({ electron: '44', chrome: '140', node: '24' }),
};

describe('PanelComponent', () => {
  test('[STPANC-BUS-U01] opens on Conexões, with the pages and the versions in the bar on the left', async () => {
    mainAnswering(answers);
    const { container } = render(<PanelComponent onTheme={() => {}} theme="nord" />);
    const view = within(container);
    await view.findByText('Codex');
    expect(container.firstElementChild?.className).toBe('flex min-h-0 flex-1 flex-row');
    expect(pagesOf(container)).toStrictEqual([
      { label: 'Conexões', current: 'page' },
      { label: 'Aparência', current: null },
    ]);
    const bar = view.getByRole('navigation');
    expect(Array.from(bar.children).map((part) => part.textContent)).toStrictEqual([
      'Conexões',
      'Aparência',
      '',
      'Electron v44Chromium v140Node v24',
    ]);
    expect(pageOf(container)).toStrictEqual(['Conexões', 'Claude CodeConectarCodexConectar']);
  });

  test('[STPANC-BUS-U02] Aparência shows the themes, the one in use marked, and choosing one hands it to onTheme', async () => {
    mainAnswering(answers);
    const chosen: string[] = [];
    const { container } = render(
      <PanelComponent onTheme={(theme) => chosen.push(theme)} theme="nord" />,
    );
    const view = within(container);
    await view.findByText('Codex');
    fireEvent.click(view.getByText('Aparência'));
    expect(pagesOf(container)).toStrictEqual([
      { label: 'Conexões', current: null },
      { label: 'Aparência', current: 'page' },
    ]);
    expect(pageOf(container)).toHaveLength(2);
    expect(pageOf(container)[0]).toBe('Aparência');
    expect(view.getByText('Nord').closest('button')?.getAttribute('aria-pressed')).toBe('true');
    expect(view.queryByText('Codex')).toBe(null);
    fireEvent.click(view.getByText('Dracula'));
    expect(chosen).toStrictEqual(['dracula']);
  });

  test('[STPANC-BUS-U03] going back to Conexões shows the harnesses again', async () => {
    mainAnswering(answers);
    const { container } = render(<PanelComponent onTheme={() => {}} theme="nord" />);
    const view = within(container);
    fireEvent.click(view.getByText('Aparência'));
    fireEvent.click(view.getAllByText('Conexões')[0] ?? container);
    await view.findByText('Codex');
    expect(view.queryByText('Nord')).toBe(null);
    expect(pageOf(container)).toStrictEqual(['Conexões', 'Claude CodeConectarCodexConectar']);
  });
});
