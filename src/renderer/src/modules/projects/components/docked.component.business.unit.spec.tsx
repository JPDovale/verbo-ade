import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { DockedComponent } from './docked.component';

const login: Sandbox = {
  id: 'login',
  kind: 'task',
  project: '/loja',
  name: 'Login',
  path: '/copias/login',
  from: 'main',
  branch: 'verbo/login',
  ports: { PORT: 20001, COMPOSE_POSTGRES_5432: 20002 },
  status: 'running',
  url: 'http://localhost:20001',
  error: null,
};

/** Monta o sandbox (sem composes: nenhum container), anotando o que os botões pedem. */
function docked(sandbox: Sandbox) {
  const pressed: unknown[] = [];
  window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ containers: [], apps: [] })));
  const element = render(
    <DockedComponent
      onStart={() => pressed.push('start')}
      onStop={() => pressed.push('stop')}
      onTerminal={() => pressed.push('terminal')}
      onVisit={(port) => pressed.push(port)}
      sandbox={sandbox}
    />,
  );
  return { pressed, ...element, view: within(element.container) };
}

describe('DockedComponent', () => {
  test('[DOCKE-BUS-U01] closed, only the state and the branch; it can be stopped without opening', () => {
    document.documentElement.lang = 'en';
    const { container, pressed, view } = docked(login);
    expect(container.textContent).toBe('runningverbo/login');
    expect(
      view.getByRole('button', { name: 'verbo/login: running' }).getAttribute('aria-expanded'),
    ).toBe('false');
    fireEvent.click(view.getByRole('button', { name: 'Stop' }));
    expect(pressed).toStrictEqual(['stop']);
    expect(container.textContent).toBe('runningverbo/login');
  });

  test('[DOCKE-BUS-U02] a fallen one says why without opening, and can be started', () => {
    document.documentElement.lang = 'en';
    const { pressed, view } = docked({
      ...login,
      status: 'failed',
      url: null,
      branch: null,
      error: 'O comando saiu com 1.',
    });
    expect(view.getByText('O comando saiu com 1.').tagName).toBe('P');
    fireEvent.click(view.getByRole('button', { name: 'Start' }));
    expect(pressed).toStrictEqual(['start']);
  });

  test('[DOCKE-BUS-U03] pressing the line reads the services, then opens the ports, only the numbers, and a port asks to open it', async () => {
    document.documentElement.lang = 'en';
    const { container, pressed, view } = docked(login);
    fireEvent.click(view.getByRole('button', { name: 'verbo/login: running' }));
    expect(container.textContent).toBe('runningverbo/loginLoading…');
    const port = await view.findByRole('button', { name: 'Open port 20002 in the browser' });
    expect(container.textContent).toBe('runningverbo/loginPORT20001postgres · 543220002');
    fireEvent.click(port);
    expect(pressed).toStrictEqual([20002]);
  });
});
