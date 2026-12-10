import { act, fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { Strip } from '../../../design-system/primitives/strip.primitive';
import { TitleBarComponent } from './title-bar.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

const NOTHING_NEW = {
  status: 'idle',
  current: '1.0.0',
  version: null,
  progress: null,
  detail: null,
};

/**
 * A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada (sem
 * resposta dada, nenhuma conta para mostrar o uso, nenhuma leitura da máquina e nenhuma versão nova
 * do app).
 */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  const all: Record<string, unknown> = {
    'connections:usage': ok({ accounts: [] }),
    'machine:usage': fail({ code: 'io-failed', message: 'sem /proc' }),
    'updates:state': ok(NOTHING_NEW),
    ...answers,
  };
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(all[channel]);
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
  'no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 size-7 rounded-md';
const minimize = {
  label: 'Minimize',
  title: 'Minimize',
  icon: 'lucide lucide-minus shrink-0 size-3.5',
  className: `${WINDOW_BUTTON} text-faint hover:bg-line hover:text-text`,
};
const close = {
  label: 'Close',
  title: 'Close',
  icon: 'lucide lucide-x shrink-0 size-3.5',
  className: `${WINDOW_BUTTON} text-faint hover:bg-danger hover:text-canvas`,
};
const maximize = {
  label: 'Maximize',
  title: 'Maximize',
  icon: 'lucide lucide-square shrink-0 size-3.5',
  className: `${WINDOW_BUTTON} text-faint hover:bg-line hover:text-text`,
};
const restore = {
  label: 'Restore',
  title: 'Restore',
  icon: 'lucide lucide-copy shrink-0 size-3.5',
  className: `${WINDOW_BUTTON} text-faint hover:bg-line hover:text-text`,
};

describe('TitleBarComponent', () => {
  test('[SHTITC-BUS-U01] shows the mark and, in the corner, the window controls close together (the usage lives in the status bar), asking the window on mount', async () => {
    const calls = mainAnswering({ 'window:state': ok({ maximized: false }) });
    const { container } = render(<TitleBarComponent />);
    await waitFor(() =>
      expect(calls).toStrictEqual([
        { channel: 'window:state', input: {} },
        { channel: 'updates:state', input: {} },
      ]),
    );
    const bar = container.firstElementChild;
    expect(bar?.className).toBe('flex shrink-0 items-center drag-region h-9 flex-row px-3');
    expect(Array.from(bar?.children ?? []).map((part) => part.nodeName)).toStrictEqual([
      'DIV',
      'DIV',
      'DIV',
    ]);
    const mark = within(container).getByRole('img');
    expect(mark.parentElement).toBe(bar?.children[0]);
    expect(mark.getAttribute('aria-label')).toBe('Verbo ADE');
    expect(mark.getAttribute('class')).toBe('shrink-0 fill-current text-text size-4');
    expect(bar?.children[1]?.className).toBe('min-w-16 flex-1');
    expect(bar?.children[2]?.className).toBe('flex flex-row gap-0.5 items-center');
    expect(bar?.textContent).toBe('');
    expect(controlsOf(container)).toStrictEqual([minimize, maximize, close]);
  });

  test('[SHTITC-BUS-U02] a maximized window offers Restore instead of Maximize', async () => {
    mainAnswering({ 'window:state': ok({ maximized: true }) });
    const { container } = render(<TitleBarComponent />);
    await within(container).findByLabelText('Restore');
    expect(controlsOf(container)).toStrictEqual([minimize, restore, close]);
  });

  test('[SHTITC-BUS-U03] Minimize and Close call their channels', async () => {
    const calls = mainAnswering({
      'window:state': ok({ maximized: false }),
      'window:minimize': ok({ maximized: false }),
      'window:close': ok({ maximized: false }),
    });
    const { container } = render(<TitleBarComponent />);
    const view = within(container);
    fireEvent.click(view.getByLabelText('Minimize'));
    fireEvent.click(view.getByLabelText('Close'));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel.startsWith('window:'))).toStrictEqual([
        { channel: 'window:state', input: {} },
        { channel: 'window:minimize', input: {} },
        { channel: 'window:close', input: {} },
      ]),
    );
  });

  test('[SHTITC-BUS-U04] Maximize calls window:maximize and turns into Restore', async () => {
    const calls = mainAnswering({
      'window:state': ok({ maximized: false }),
      'window:maximize': ok({ maximized: true }),
    });
    const { container } = render(<TitleBarComponent />);
    const view = within(container);
    await waitFor(() => expect(calls).toHaveLength(2));
    fireEvent.click(view.getByLabelText('Maximize'));
    await view.findByLabelText('Restore');
    expect(controlsOf(container)).toStrictEqual([minimize, restore, close]);
    expect(calls.filter((call) => call.channel.startsWith('window:'))).toStrictEqual([
      { channel: 'window:state', input: {} },
      { channel: 'window:maximize', input: {} },
    ]);
  });

  test('[SHTITC-BUS-U05] a downloaded version shows a green button beside the window controls, and pressing it restarts the app to install', async () => {
    const calls = mainAnswering({
      'window:state': ok({ maximized: false }),
      'updates:state': ok({ ...NOTHING_NEW, status: 'ready', version: '1.1.0' }),
      'updates:install': ok({ restarting: true }),
    });
    const { container } = render(<TitleBarComponent />);
    const view = within(container);
    const button = await view.findByLabelText('Version 1.1.0 is ready: restart to update');
    expect(controlsOf(container)).toStrictEqual([
      {
        label: 'Version 1.1.0 is ready: restart to update',
        title: 'Version 1.1.0 is ready: restart to update',
        icon: 'lucide lucide-download shrink-0 size-3.5',
        className: `${WINDOW_BUTTON} text-positive hover:bg-line`,
      },
      minimize,
      maximize,
      close,
    ]);
    expect(
      Array.from(container.firstElementChild?.children ?? []).map((part) => part.nodeName),
    ).toStrictEqual(['DIV', 'DIV', 'BUTTON', 'DIV']);
    fireEvent.click(button);
    await waitFor(() =>
      expect(calls.filter((call) => call.channel.startsWith('updates:'))).toStrictEqual([
        { channel: 'updates:state', input: {} },
        { channel: 'updates:install', input: {} },
      ]),
    );
  });

  test('[SHTITC-BUS-U06] a version still downloading shows no button', async () => {
    const calls = mainAnswering({
      'window:state': ok({ maximized: false }),
      'updates:state': ok({ ...NOTHING_NEW, status: 'downloading', version: '1.1.0', progress: 9 }),
    });
    const { container } = render(<TitleBarComponent />);
    await waitFor(() => expect(calls).toHaveLength(2));
    await act(() => Promise.resolve());
    expect(controlsOf(container)).toStrictEqual([minimize, maximize, close]);
  });

  test('[SHTITC-BUS-U08] the strip of contexts sits right after the brand, in the same group, in place of the selector', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({ 'window:state': ok({ maximized: false }) });
    const { container } = render(
      <TitleBarComponent
        contexts={
          <Strip label="Contexts" variant="title">
            <button type="button">Personal</button>
            <button type="button">Loja</button>
          </Strip>
        }
      />,
    );
    const strip = await within(container).findByRole('group', { name: 'Contexts' });
    const brand = container.firstElementChild?.firstElementChild;
    expect(Array.from(brand?.children ?? [], (part) => part.nodeName)).toStrictEqual([
      'svg',
      'DIV',
    ]);
    expect(brand?.lastElementChild).toBe(strip);
    // O grupo só encolhe (a faixa rola de lado); o resto fica com o espaço que arrasta a janela.
    expect(brand?.className.split(' ').at(-1)).toBe('min-w-0');
    expect(brand?.nextElementSibling?.className).toBe('min-w-16 flex-1');
    expect(
      within(strip)
        .getAllByRole('button')
        .map((tab) => tab.textContent),
    ).toStrictEqual(['Personal', 'Loja']);
    expect(within(container).queryByRole('button', { name: 'Context' })).toBe(null);
  });
});
