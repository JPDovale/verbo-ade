import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { BrowserState } from '../../../../../shared/schemas/browser.schema';
import type { Scope } from '../hooks/use-tabs.hook';
import { WindowComponent } from './window.component';

/** A Pessoal, com todas as abas dela (as dos chats também). */
const PERSONAL: Scope = {
  key: '',
  ownerOf: () => '',
  claimed: {},
  claim: () => {},
  last: undefined,
  remember: () => {},
};

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade: toda operação do navegador responde o estado dado, e cada chamada fica anotada. */
function mainAnswering(state: unknown): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(state);
  });
  return calls;
}

const TWO: BrowserState = {
  tabs: [
    {
      id: 'b1',
      url: 'about:blank',
      title: '',
      loading: false,
      back: false,
      forward: false,
      owner: null,
    },
    {
      id: 'b2',
      url: 'http://localhost:5173/',
      title: 'Loja',
      loading: true,
      back: true,
      forward: false,
      owner: { chat: 'loja', title: 'Conferir a loja' },
    },
  ],
  active: 'b2',
  driven: 1,
};

/** As chamadas da pessoa (sem as releituras e os lugares da página). */
function asked(calls: readonly Call[]): Call[] {
  return calls.filter(
    (call) => call.channel !== 'browser:state' && call.channel !== 'browser:place',
  );
}

describe('WindowComponent (browser)', () => {
  test('[WIND1-BUS-U01] shows the tabs (the agent ones with their icon), the controls and who uses the tab on show', async () => {
    mainAnswering(ok(TWO));
    const { container } = render(<WindowComponent close={<span>fechar</span>} scope={PERSONAL} />);
    const view = within(container);
    expect(await view.findByText('used by Conferir a loja')).toBeInstanceOf(HTMLSpanElement);
    expect(view.getAllByTitle('New tab')[0]?.querySelector('svg')?.getAttribute('data-icon')).toBe(
      'browser',
    );
    expect(view.getByTitle('Loja').querySelector('svg')?.getAttribute('data-icon')).toBe('loading');
    expect(view.getByTitle('Loja').getAttribute('aria-current')).toBe('page');
    expect(view.getByDisplayValue('http://localhost:5173/').getAttribute('aria-label')).toBe(
      'Address or search',
    );
    expect(view.getByRole('button', { name: 'Back' }).getAttribute('disabled')).toBe(null);
    expect(view.getByRole('button', { name: 'Forward' }).getAttribute('disabled')).toBe('');
    expect(view.getByRole('button', { name: 'Stop' }).getAttribute('disabled')).toBe(null);
    expect(view.getByText('fechar').tagName).toBe('SPAN');
  });

  test('[WIND1-BUS-U02] what the person does goes to the browser: pick, close, go back, stop, open and type an address', async () => {
    const calls = mainAnswering(ok(TWO));
    const { container } = render(<WindowComponent close={<span />} scope={PERSONAL} />);
    const view = within(container);
    await view.findByTitle('Loja');
    fireEvent.click(view.getAllByTitle('New tab')[0] ?? container);
    fireEvent.click(view.getAllByRole('button', { name: 'Close tab' })[1] ?? container);
    fireEvent.click(view.getByRole('button', { name: 'Back' }));
    fireEvent.click(view.getByRole('button', { name: 'Stop' }));
    fireEvent.click(view.getAllByRole('button', { name: 'New tab' }).at(-1) ?? container);
    const address = view.getByRole('textbox', { name: 'Address or search' });
    fireEvent.change(address, { target: { value: '  ' } });
    fireEvent.keyDown(address, { key: 'Enter' });
    fireEvent.change(address, { target: { value: 'localhost:3000' } });
    fireEvent.keyDown(address, { key: 'Enter' });
    await waitFor(() => expect(asked(calls).length).toBe(6));
    expect(asked(calls)).toStrictEqual([
      { channel: 'browser:select', input: { tab: 'b1' } },
      { channel: 'browser:close', input: { tab: 'b2' } },
      { channel: 'browser:go', input: { tab: 'b2', to: 'back' } },
      { channel: 'browser:go', input: { tab: 'b2', to: 'stop' } },
      { channel: 'browser:open', input: {} },
      { channel: 'browser:go', input: { tab: 'b2', to: 'localhost:3000' } },
    ]);
  });

  test('[WIND1-BUS-U03] with no tab, the invitation to open one; typing an address opens it there', async () => {
    const calls = mainAnswering(ok({ tabs: [], active: null, driven: 0 }));
    const { container } = render(<WindowComponent close={<span />} scope={PERSONAL} />);
    const view = within(container);
    expect(
      await view.findByText(
        'No tab open. Agents open their own when they need to check something in the browser.',
      ),
    ).toBeInstanceOf(HTMLParagraphElement);
    expect(view.getByRole('button', { name: 'Reload' }).getAttribute('disabled')).toBe('');
    fireEvent.click(view.getByText('New tab', { selector: 'button' }));
    const address = view.getByRole('textbox', { name: 'Address or search' });
    fireEvent.change(address, { target: { value: 'example.com' } });
    fireEvent.keyDown(address, { key: 'Enter' });
    await waitFor(() => expect(asked(calls).length).toBe(2));
    expect(asked(calls)).toStrictEqual([
      { channel: 'browser:open', input: {} },
      { channel: 'browser:open', input: { url: 'example.com' } },
    ]);
  });

  test('[WIND1-BUS-U04] a browser that does not answer is said in the window', async () => {
    mainAnswering(fail({ code: 'no-window', message: 'Sem janela.' }));
    const { container } = render(<WindowComponent close={<span />} scope={PERSONAL} />);
    expect(await within(container).findByText('The browser did not answer.')).toBeInstanceOf(
      HTMLParagraphElement,
    );
  });

  test('[WIND1-BUS-U05] shows only the tabs of its context, and the area shows the tab on show in it, not the active one of another', async () => {
    const calls = mainAnswering(ok({ ...TWO, active: 'b1' }));
    const scope: Scope = {
      ...PERSONAL,
      key: '/home/ana/loja',
      ownerOf: (chat) => ({ loja: '/home/ana/loja' })[chat],
      claimed: { b1: '' },
    };
    const { container } = render(<WindowComponent close={<span />} scope={scope} />);
    const view = within(container);
    expect((await view.findByTitle('Loja')).getAttribute('aria-current')).toBe('page');
    expect(view.queryByText('New tab', { selector: 'span' })).toBe(null);
    expect(view.getByText('used by Conferir a loja').tagName).toBe('SPAN');
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'browser:place').at(-1)).toStrictEqual({
        channel: 'browser:place',
        input: { bounds: null, tab: 'b2' },
      }),
    );
  });
});
