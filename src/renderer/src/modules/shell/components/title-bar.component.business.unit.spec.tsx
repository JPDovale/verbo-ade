import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { TitleBarComponent } from './title-bar.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

/** Os controles da janela como quem usa o app os vê: o nome, o desenho e o estilo. */
function controlsOf(container: HTMLElement) {
  return within(container)
    .getAllByRole('button')
    .map((button) => ({
      label: button.getAttribute('aria-label'),
      title: button.getAttribute('title'),
      icon: button.querySelector('svg')?.getAttribute('class'),
      className: button.className,
    }));
}

const WINDOW_BUTTON =
  'no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 size-6 rounded';
const minimize = {
  label: 'Minimizar',
  title: 'Minimizar',
  icon: 'lucide lucide-minus shrink-0 size-3',
  className: `${WINDOW_BUTTON} text-faint hover:bg-line hover:text-text`,
};
const close = {
  label: 'Fechar',
  title: 'Fechar',
  icon: 'lucide lucide-x shrink-0 size-3',
  className: `${WINDOW_BUTTON} text-faint hover:bg-danger hover:text-canvas`,
};
const maximize = {
  label: 'Maximizar',
  title: 'Maximizar',
  icon: 'lucide lucide-square shrink-0 size-3',
  className: `${WINDOW_BUTTON} text-faint hover:bg-line hover:text-text`,
};
const restore = {
  label: 'Restaurar',
  title: 'Restaurar',
  icon: 'lucide lucide-copy shrink-0 size-3',
  className: `${WINDOW_BUTTON} text-faint hover:bg-line hover:text-text`,
};

describe('TitleBarComponent', () => {
  test('[SHTITC-BUS-U01] shows the mark and, in the corner, the window controls close together, asking the state on mount', async () => {
    const calls = mainAnswering({ 'window:state': ok({ maximized: false }) });
    const { container } = render(<TitleBarComponent />);
    await waitFor(() => expect(calls).toStrictEqual([{ channel: 'window:state', input: {} }]));
    const bar = container.firstElementChild;
    expect(bar?.className).toBe(
      'flex shrink-0 items-center border-line bg-chrome drag-region h-8 flex-row border-b px-2.5',
    );
    expect(Array.from(bar?.children ?? []).map((part) => part.nodeName)).toStrictEqual([
      'IMG',
      'DIV',
      'DIV',
    ]);
    const mark = within(container).getByRole('img');
    expect(mark.getAttribute('alt')).toBe('Imago');
    expect(mark.className).toBe('size-4');
    expect(bar?.children[1]?.className).toBe('flex-1');
    expect(bar?.children[2]?.className).toBe('flex flex-row gap-0.5 items-center');
    expect(bar?.textContent).toBe('');
    expect(controlsOf(container)).toStrictEqual([minimize, maximize, close]);
  });

  test('[SHTITC-BUS-U02] a maximized window offers Restaurar instead of Maximizar', async () => {
    mainAnswering({ 'window:state': ok({ maximized: true }) });
    const { container } = render(<TitleBarComponent />);
    await within(container).findByLabelText('Restaurar');
    expect(controlsOf(container)).toStrictEqual([minimize, restore, close]);
  });

  test('[SHTITC-BUS-U03] Minimizar and Fechar call their channels', async () => {
    const calls = mainAnswering({
      'window:state': ok({ maximized: false }),
      'window:minimize': ok({ maximized: false }),
      'window:close': ok({ maximized: false }),
    });
    const { container } = render(<TitleBarComponent />);
    const view = within(container);
    fireEvent.click(view.getByLabelText('Minimizar'));
    fireEvent.click(view.getByLabelText('Fechar'));
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'window:state', input: {} },
        { channel: 'window:minimize', input: {} },
        { channel: 'window:close', input: {} },
      ]),
    );
  });

  test('[SHTITC-BUS-U04] Maximizar calls window:maximize and turns into Restaurar', async () => {
    const calls = mainAnswering({
      'window:state': ok({ maximized: false }),
      'window:maximize': ok({ maximized: true }),
    });
    const { container } = render(<TitleBarComponent />);
    const view = within(container);
    await waitFor(() => expect(calls).toHaveLength(1));
    fireEvent.click(view.getByLabelText('Maximizar'));
    await view.findByLabelText('Restaurar');
    expect(controlsOf(container)).toStrictEqual([minimize, restore, close]);
    expect(calls).toStrictEqual([
      { channel: 'window:state', input: {} },
      { channel: 'window:maximize', input: {} },
    ]);
  });
});
