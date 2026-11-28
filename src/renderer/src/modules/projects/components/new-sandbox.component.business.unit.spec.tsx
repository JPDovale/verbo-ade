import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { NewSandboxComponent } from './new-sandbox.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const shop = '/home/ana/loja';
const recipe = ok({ text: 'version: 1\nrun: pnpm dev\nports:\n  - env: PORT\n', suggested: '' });

/** Monta a subida na pasta dada (a raiz do projeto, de começo), anotando cada pedido e respondendo `main.answer`. */
function creating(
  main: { answer: string | undefined; waiting?: Promise<string | undefined> },
  place?: string,
) {
  const created: string[] = [];
  const { container } = render(
    <NewSandboxComponent
      place={place}
      onCreate={(asked) => {
        created.push(asked);
        return main.waiting ?? Promise.resolve(main.answer);
      }}
      project={shop}
    />,
  );
  const view = within(container);
  return { created, container, view, create: view.getByRole('button', { name: 'Start here' }) };
}

describe('NewSandboxComponent', () => {
  test('[NEWSAN-BUS-U01] shows the folder the application starts in, without a name, a branch or a copy to choose', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({ 'sandboxes:recipe': recipe });
    const { view, create } = creating({ answer: undefined });
    expect(view.getByText('Folder')).toBeInstanceOf(HTMLElement);
    expect(view.getByText(shop)).toBeInstanceOf(HTMLElement);
    expect(
      view.getByText(
        'The application starts in this folder, on the branch it is on: no copy and no new branch. Ports and containers of its own keep it apart from the other runs.',
      ),
    ).toBeInstanceOf(HTMLElement);
    expect(create.textContent).toBe('Start here');
    expect(create.hasAttribute('disabled')).toBe(false);
    expect(view.queryByRole('textbox', { name: 'Name' })).toBe(null);
    expect(view.queryByRole('button', { name: 'Start from' })).toBe(null);
    expect(await view.findByRole('textbox', { name: 'How the app starts' })).toBeInstanceOf(
      HTMLElement,
    );
    expect(calls).toStrictEqual([{ channel: 'sandboxes:recipe', input: { project: shop } }]);
  });

  test('[NEWSAN-BUS-U02] starting hands over the folder; a refusal shows why, and the next try clears it', async () => {
    mainAnswering({ 'sandboxes:recipe': recipe });
    const main: { answer: string | undefined } = { answer: 'O projeto não tem a receita.' };
    const { created, view, create } = creating(main);
    fireEvent.click(create);
    expect(await view.findByText('O projeto não tem a receita.')).toBeInstanceOf(HTMLElement);
    expect(created).toStrictEqual([shop]);
    main.answer = undefined;
    fireEvent.click(create);
    await waitFor(() => expect(view.queryByText('O projeto não tem a receita.')).toBe(null));
    expect(created).toStrictEqual([shop, shop]);
    expect(create.hasAttribute('disabled')).toBe(false);
  });

  test('[NEWSAN-BUS-U03] in the copy of a task, the application starts in that folder', async () => {
    mainAnswering({ 'sandboxes:recipe': recipe });
    const copy = '/home/ana/.verbo/sandboxes/busca-t1';
    const { created, view, create } = creating({ answer: undefined }, copy);
    expect(view.getByText(copy)).toBeInstanceOf(HTMLElement);
    fireEvent.click(create);
    await waitFor(() => expect(created).toStrictEqual([copy]));
  });

  test('[NEWSAN-BUS-U04] while it starts, the button is off and says so', async () => {
    mainAnswering({ 'sandboxes:recipe': recipe });
    const { promise, resolve } = Promise.withResolvers<string | undefined>();
    const { view, create } = creating({ answer: undefined, waiting: promise });
    fireEvent.click(create);
    expect(create.hasAttribute('disabled')).toBe(true);
    expect(view.getByText('Starting…')).toBeInstanceOf(HTMLElement);
    resolve('');
    await waitFor(() => expect(create.hasAttribute('disabled')).toBe(false));
  });
});
