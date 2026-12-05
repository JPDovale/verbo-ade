import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { CodeHostConnection } from '../hooks/use-code-host.hook';
import { CodeHostStepComponent } from './code-host-step.component';

/** O login no passo dado, anotando cada ação pedida pela janela. */
function stepIn(flow: CodeHostConnection['flow']) {
  const actions: unknown[] = [];
  const github: CodeHostConnection = {
    host: { id: 'github', label: 'GitHub', mcp: null },
    state: { status: 'ready', accounts: [] },
    flow,
    connect: () => actions.push(['connect']),
    close: () => actions.push(['close']),
    remove: () => Promise.resolve(),
  };
  const { container } = render(<CodeHostStepComponent connection={github} />);
  return { container, actions, view: within(container) };
}

describe('CodeHostStepComponent', () => {
  test('[GHSTEP-BUS-U01] closed shows nothing; starting says the login is opening', () => {
    document.documentElement.lang = 'en';
    expect(stepIn({ step: 'closed' }).container.innerHTML).toBe('');
    expect(stepIn({ step: 'starting' }).container.textContent).toBe('Opening the sign-in…');
  });

  test('[GHSTEP-BUS-U02] the device step shows the code to type, the link to the page and that it waits', () => {
    document.documentElement.lang = 'en';
    const { container, view } = stepIn({
      step: 'device',
      url: 'https://github.com/login/device',
      code: 'ABCD-1234',
    });
    expect(
      Array.from(container.firstElementChild?.children ?? []).map((part) => part.textContent),
    ).toStrictEqual([
      'Type this code on the GitHub page:',
      'ABCD-1234',
      'Open GitHub',
      'Waiting for you to sign in on GitHub…',
    ]);
    expect(view.getByRole('link', { name: 'Open GitHub' }).getAttribute('href')).toBe(
      'https://github.com/login/device',
    );
  });

  test('[GHSTEP-BUS-U03] a failure says why, and trying again connects once more', () => {
    document.documentElement.lang = 'en';
    const { container, view, actions } = stepIn({ step: 'failed', message: 'O código expirou.' });
    expect(container.textContent).toBe('O código expirou.Try again');
    fireEvent.click(view.getByRole('button', { name: 'Try again' }));
    expect(actions).toStrictEqual([['connect']]);
  });
});
