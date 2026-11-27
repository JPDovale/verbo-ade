import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Brand } from '../../../design-system/primitives/brand.primitive';
import type { Connect, ConnectState } from '../hooks/use-connect.hook';
import { ConnectDialogComponent } from './connect-dialog.component';

/** Uma conexão no passo dado, anotando cada ação pedida pelo diálogo. */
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

/** O diálogo no passo dado. */
function dialogOf(state: ConnectState) {
  const { connect, actions } = connectOf(state);
  const { container } = render(<ConnectDialogComponent connect={connect} />);
  return { container, actions, view: within(container) };
}

/** O passo do diálogo (o que vem depois do topo). */
function stepOf(container: HTMLElement): string | undefined {
  return within(container).getByRole('dialog').children[1]?.outerHTML;
}

const LOADER =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-loader-circle lucide-loader-2 shrink-0 size-3.5 text-accent animate-spin" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>';
const SPACER = '<div aria-hidden="true" class="flex-1"></div>';
const BUTTON =
  'flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-40';
const INPUT =
  'h-8 w-full min-w-0 rounded-md border border-line bg-chrome px-2.5 text-sm text-text outline-none placeholder:text-faint focus:border-accent';
const CLOSE =
  '<button aria-label="Fechar" aria-pressed="false" class="no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 size-7 rounded-md text-faint hover:bg-line hover:text-text" title="Fechar" type="button"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x shrink-0 size-3.5" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button>';
const URL = 'https://claude.ai/login';
const browser = { step: 'browser', provider: 'claude-code', url: URL, needsCode: false } as const;

/** O passo do navegador: o aviso, o link para abrir de novo e, depois, `rest`. */
function browserStep(rest: string): string {
  return (
    `<div class="flex flex-col gap-2 items-stretch"><div class="flex flex-row gap-2 items-center">${LOADER}` +
    `<p class="text-xs text-muted">Continue no navegador</p>${SPACER}` +
    `<a class="text-xs text-muted underline-offset-2 hover:text-text hover:underline" href="${URL}" rel="noreferrer" target="_blank">Abrir de novo</a>` +
    `</div>${rest}</div>`
  );
}

/** A linha do código: o campo com o valor e o botão Enviar. */
function codeEntry(value: string, disabled: string): string {
  return (
    `<div class="flex flex-row gap-2 items-center"><input aria-label="Código" class="${INPUT}" placeholder="Código" spellcheck="false" type="text" value="${value}">` +
    `<button class="${BUTTON} bg-accent text-chrome hover:brightness-110"${disabled} type="button">Enviar</button></div>`
  );
}

describe('ConnectDialogComponent', () => {
  test('[STDLGC-BUS-U01] closed, shows nothing', () => {
    const { container } = dialogOf({ step: 'closed' });
    expect(container.innerHTML).toBe('');
  });

  test('[STDLGC-BUS-U02] starting, is the dialog of the harness saying it is opening the login', () => {
    const brand = render(<Brand name="claude-code" size="small" />).container.innerHTML;
    const { container } = dialogOf({ step: 'starting', provider: 'claude-code' });
    expect(container.innerHTML).toBe(
      '<div class="fixed inset-0 z-10 flex items-center justify-center"><button aria-label="Fechar" class="absolute inset-0 cursor-default bg-chrome opacity-80" tabindex="-1" type="button"></button>' +
        '<dialog aria-label="Conectar Claude Code" aria-modal="true" class="relative m-0 flex w-80 flex-col gap-4 rounded-xl border border-line-strong bg-canvas p-4 text-text" open="">' +
        `<div class="flex flex-row gap-2 items-center">${brand}<span class="min-w-0 truncate text-sm text-text">Claude Code</span>${SPACER}${CLOSE}</div>` +
        `<div class="flex flex-row gap-2 items-center">${LOADER}<p class="text-xs text-muted">Abrindo o login…</p></div>` +
        '</dialog></div>',
    );
  });

  test('[STDLGC-BUS-U03] Fechar, a click outside and Esc close the dialog', () => {
    const { actions, view } = dialogOf({ step: 'starting', provider: 'codex' });
    const dialog = view.getByRole('dialog', { name: 'Conectar Codex' });
    fireEvent.click(within(dialog).getByLabelText('Fechar'));
    fireEvent.click(dialog.previousElementSibling ?? dialog);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(actions).toStrictEqual([['close'], ['close'], ['close']]);
  });

  test('[STDLGC-BUS-U04] in the browser, says to continue there, with a link to open the page again', () => {
    const { container } = dialogOf(browser);
    expect(stepOf(container)).toBe(browserStep(''));
  });

  test('[STDLGC-BUS-U05] when the login may show a code, asks for it; Enviar stays off while it is blank', () => {
    const { container, actions, view } = dialogOf({ ...browser, needsCode: true });
    expect(stepOf(container)).toBe(browserStep(codeEntry('', ' disabled=""')));
    const field = view.getByLabelText('Código');
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: '   ' } });
    expect(stepOf(container)).toBe(browserStep(codeEntry('   ', ' disabled=""')));
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(actions).toStrictEqual([]);
  });

  test('[STDLGC-BUS-U06] Enviar and Enter hand the code, trimmed, to sendCode', () => {
    const { container, actions, view } = dialogOf({ ...browser, needsCode: true });
    const field = view.getByLabelText('Código');
    fireEvent.change(field, { target: { value: ' 12 ' } });
    expect(stepOf(container)).toBe(browserStep(codeEntry(' 12 ', '')));
    fireEvent.click(view.getByText('Enviar'));
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(actions).toStrictEqual([
      ['sendCode', '12'],
      ['sendCode', '12'],
    ]);
  });

  test('[STDLGC-BUS-U07] shows the error of the browser step below it', () => {
    const { container } = dialogOf({ ...browser, needsCode: true, error: 'Código errado.' });
    expect(stepOf(container)).toBe(
      browserStep(
        `${codeEntry('', ' disabled=""')}<p class="text-xs text-danger">Código errado.</p>`,
      ),
    );
  });

  test('[STDLGC-BUS-U08] failed, shows why and offers to try again with the same harness', () => {
    const { container, actions, view } = dialogOf({
      step: 'failed',
      provider: 'codex',
      message: 'CLI ausente.',
    });
    expect(stepOf(container)).toBe(
      '<div class="flex flex-col gap-2 items-stretch"><p class="text-xs text-danger">CLI ausente.</p>' +
        `<button class="${BUTTON} border border-line text-text hover:bg-surface" type="button">Tentar de novo</button></div>`,
    );
    fireEvent.click(view.getByText('Tentar de novo'));
    expect(actions).toStrictEqual([['open', 'codex']]);
  });

  test('[STDLGC-BUS-U09] a new step starts clean: the code typed before is gone', () => {
    const typing = connectOf({ ...browser, needsCode: true });
    const { container, rerender } = render(<ConnectDialogComponent connect={typing.connect} />);
    fireEvent.change(within(container).getByLabelText('Código'), { target: { value: '12' } });
    rerender(
      <ConnectDialogComponent
        connect={connectOf({ step: 'starting', provider: 'claude-code' }).connect}
      />,
    );
    rerender(<ConnectDialogComponent connect={typing.connect} />);
    expect(stepOf(container)).toBe(browserStep(codeEntry('', ' disabled=""')));
  });
});
