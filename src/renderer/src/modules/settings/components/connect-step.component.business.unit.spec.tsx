import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Connect, ConnectState } from '../hooks/use-connect.hook';
import { ConnectStepComponent } from './connect-step.component';

/** Uma conexão no passo dado, anotando cada ação pedida pelo passo. */
function connectOf(state: ConnectState) {
  const actions: unknown[] = [];
  const connect: Connect = {
    state,
    open: (provider) => actions.push(['open', provider]),
    reconnect: (connection) => actions.push(['reconnect', connection.id]),
    sendCode: (code) => actions.push(['sendCode', code]),
    close: () => actions.push(['close']),
  };
  return { connect, actions };
}

/** O passo, como corpo da janela de conexão. */
function stepIn(state: ConnectState) {
  const { connect, actions } = connectOf(state);
  const { container } = render(<ConnectStepComponent connect={connect} />);
  return { container, actions, view: within(container) };
}

/** O passo inteiro. */
function stepOf(container: HTMLElement): string | undefined {
  return container.firstElementChild?.outerHTML;
}

const LOADER =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-loader-circle lucide-loader-2 shrink-0 size-4 text-accent animate-spin" aria-hidden="true" data-icon="loading"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>';
const SPACER = '<div aria-hidden="true" class="flex-1"></div>';
const BUTTON =
  'flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-40';
const INPUT =
  'w-full min-w-0 border border-line bg-chrome px-2.5 text-text outline-none placeholder:text-faint focus:border-accent h-8 rounded-md text-sm';
const URL = 'https://claude.ai/login';
const browser = { step: 'browser', provider: 'claude-code', url: URL, needsCode: false } as const;

/** O passo do navegador: o aviso, o link para abrir de novo e, depois, `rest`. */
function browserStep(rest: string): string {
  return (
    `<div class="flex flex-col gap-2 items-stretch"><div class="flex flex-row gap-2 items-center">${LOADER}` +
    `<p class="text-xs text-muted">Continue in the browser</p>${SPACER}` +
    `<a class="text-xs text-muted underline-offset-2 hover:text-text hover:underline" href="${URL}" rel="noreferrer" target="_blank">Open again</a>` +
    `</div>${rest}</div>`
  );
}

/** A linha do código: o campo com o valor e o botão Send. */
function codeEntry(value: string, disabled: string): string {
  return (
    `<div class="flex flex-row gap-2 items-center"><input aria-label="Code" class="${INPUT}" placeholder="Code" spellcheck="false" type="text" value="${value}">` +
    `<button class="${BUTTON} bg-accent text-chrome hover:brightness-110"${disabled} type="button">Send</button></div>`
  );
}

describe('ConnectStepComponent', () => {
  test('[STDLGC-BUS-U01] closed, shows nothing', () => {
    const { container } = stepIn({ step: 'closed' });
    expect(container.innerHTML).toBe('');
    expect(container.children).toHaveLength(0);
  });

  test('[STDLGC-BUS-U02] starting, says it is opening the login, as the body of its own window', () => {
    const { container } = stepIn({ step: 'starting', provider: 'claude-code' });
    expect(stepOf(container)).toBe(
      `<div class="flex flex-row gap-2 items-center">${LOADER}<p class="text-xs text-muted">Opening the sign-in…</p></div>`,
    );
    expect(within(container).queryByRole('dialog')).toBe(null);
  });

  test('[STDLGC-BUS-U03] has no close of its own: the window it opens in closes it', () => {
    const { view } = stepIn({ step: 'starting', provider: 'codex' });
    expect(view.queryByRole('button', { name: 'Close' })).toBe(null);
  });

  test('[STDLGC-BUS-U04] in the browser, says to continue there, with a link to open the page again', () => {
    const { container } = stepIn(browser);
    expect(stepOf(container)).toBe(browserStep(''));
  });

  test('[STDLGC-BUS-U05] when the login may show a code, asks for it; Send stays off while it is blank', () => {
    const { container, actions, view } = stepIn({ ...browser, needsCode: true });
    expect(stepOf(container)).toBe(browserStep(codeEntry('', ' disabled=""')));
    const field = view.getByLabelText('Code');
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: '   ' } });
    expect(stepOf(container)).toBe(browserStep(codeEntry('   ', ' disabled=""')));
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(actions).toStrictEqual([]);
  });

  test('[STDLGC-BUS-U06] Send and Enter hand the code, trimmed, to sendCode', () => {
    const { container, actions, view } = stepIn({ ...browser, needsCode: true });
    const field = view.getByLabelText('Code');
    fireEvent.change(field, { target: { value: ' 12 ' } });
    expect(stepOf(container)).toBe(browserStep(codeEntry(' 12 ', '')));
    fireEvent.click(view.getByText('Send'));
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(actions).toStrictEqual([
      ['sendCode', '12'],
      ['sendCode', '12'],
    ]);
  });

  test('[STDLGC-BUS-U07] shows the error of the browser step below it', () => {
    const { container } = stepIn({ ...browser, needsCode: true, error: 'Code errado.' });
    expect(stepOf(container)).toBe(
      browserStep(
        `${codeEntry('', ' disabled=""')}<p class="text-xs text-danger">Code errado.</p>`,
      ),
    );
  });

  test('[STDLGC-BUS-U08] failed, shows why and offers to try again with the same harness', () => {
    const { container, actions, view } = stepIn({
      step: 'failed',
      provider: 'codex',
      message: 'CLI ausente.',
    });
    expect(stepOf(container)).toBe(
      '<div class="flex flex-col gap-2 items-stretch"><p class="text-xs text-danger">CLI ausente.</p>' +
        `<button class="${BUTTON} border border-line text-text hover:bg-surface" type="button">Try again</button></div>`,
    );
    fireEvent.click(view.getByText('Try again'));
    expect(actions).toStrictEqual([['open', 'codex']]);
  });

  test('[STDLGC-BUS-U09] a new step starts clean: the code typed before is gone', () => {
    const typing = connectOf({ ...browser, needsCode: true });
    const { container, rerender } = render(<ConnectStepComponent connect={typing.connect} />);
    fireEvent.change(within(container).getByLabelText('Code'), { target: { value: '12' } });
    rerender(
      <ConnectStepComponent
        connect={connectOf({ step: 'starting', provider: 'claude-code' }).connect}
      />,
    );
    rerender(<ConnectStepComponent connect={typing.connect} />);
    expect(stepOf(container)).toBe(browserStep(codeEntry('', ' disabled=""')));
  });

  test('[STDLGC-BUS-U10] a login by device shows the one-time code to type on the page, with no field to paste a code', () => {
    const { container, view } = stepIn({ ...browser, userCode: 'ABCD-12345' });
    expect(stepOf(container)).toBe(
      browserStep(
        '<p class="text-xs text-muted">Enter this code on the page:</p>' +
          '<p class="text-base font-medium text-text font-mono">ABCD-12345</p>',
      ),
    );
    expect(view.queryByLabelText('Code')).toBe(null);
  });
});
