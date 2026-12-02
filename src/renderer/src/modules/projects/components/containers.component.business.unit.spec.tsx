import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { SandboxContainer } from '../../../../../shared/schemas/sandbox.schema';
import { ContainersComponent } from './containers.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor dizendo os serviços dados e aceitando o que pedirem. */
function mainWith(containers: readonly SandboxContainer[]): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    const answers: Record<string, unknown> = {
      'sandboxes:containers': ok({ containers }),
      'sandboxes:select': ok({ id: 'loja', services: null }),
      'sandboxes:halt': ok({ id: 'loja', halted: [] }),
    };
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const SERVICES: readonly SandboxContainer[] = [
  { name: 'db', chosen: false, needed: true, running: true },
  { name: 'inference', chosen: false, needed: false, running: true },
  { name: 'worker', chosen: true, needed: false, running: false },
];

describe('ContainersComponent', () => {
  test('[CONTNC-BUS-U01] one line per service: the box for the next start, the name, and a stop button on the ones up', async () => {
    document.documentElement.lang = 'pt';
    mainWith(SERVICES);
    const { container, unmount } = render(<ContainersComponent id="loja" />);
    const view = within(container);
    await view.findByText('worker');
    expect(
      view
        .getAllByRole('checkbox')
        .map((box) => [
          box.getAttribute('aria-label'),
          box instanceof HTMLInputElement && box.checked,
        ]),
    ).toStrictEqual([
      ['Subir db na próxima vez', false],
      ['Subir inference na próxima vez', false],
      ['Subir worker na próxima vez', true],
    ]);
    expect(view.getByText('dependência')).toBeInstanceOf(HTMLElement);
    expect(
      view.getAllByRole('button', { name: /^Parar / }).map((one) => one.getAttribute('aria-label')),
    ).toStrictEqual(['Parar db', 'Parar inference']);
    unmount();
  });

  test('[CONTNC-BUS-U02] checking a box saves the choice and stopping stops only that one', async () => {
    document.documentElement.lang = 'pt';
    const calls = mainWith(SERVICES);
    const { container, unmount } = render(<ContainersComponent id="loja" />);
    const view = within(container);
    fireEvent.click(await view.findByRole('checkbox', { name: 'Subir db na próxima vez' }));
    fireEvent.click(view.getByRole('button', { name: 'Parar inference' }));
    await waitFor(() =>
      expect(calls.filter(({ channel }) => channel !== 'sandboxes:containers')).toStrictEqual([
        { channel: 'sandboxes:select', input: { id: 'loja', services: ['db', 'worker'] } },
        { channel: 'sandboxes:halt', input: { id: 'loja', services: ['inference'] } },
      ]),
    );
    unmount();
  });

  test('[CONTNC-BUS-U03] without composes, nothing shows', async () => {
    const calls = mainWith([]);
    const { container, unmount } = render(<ContainersComponent id="loja" />);
    await waitFor(() => expect(calls.length).toBe(1));
    expect(container.textContent).toBe('');
    unmount();
  });
});
