import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Creation } from '../hooks/use-sandboxes.hook';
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

/** Monta a criação no projeto, anotando cada pedido e respondendo `main.answer`. */
function creating(main: { answer: string | undefined }) {
  const created: Creation[] = [];
  const { container } = render(
    <NewSandboxComponent
      onCreate={(creation) => {
        created.push(creation);
        return Promise.resolve(main.answer);
      }}
      project={shop}
    />,
  );
  const view = within(container);
  return {
    created,
    container,
    view,
    name: view.getByRole('textbox', { name: 'Name' }),
    branch: view.getByRole('textbox', { name: 'Sandbox branch' }),
    from: view.getByRole('button', { name: 'Start from' }),
    create: view.getByRole('button', { name: 'Create and start' }),
  };
}

/** O valor de um campo de texto. */
function valueOf(field: HTMLElement): string | null {
  return field.getAttribute('value');
}

describe('NewSandboxComponent', () => {
  test('[NEWSAN-BUS-U01] starts from the base of the project, and the branch follows the name as sandbox/<name>', async () => {
    document.documentElement.lang = 'en';
    const calls = mainAnswering({
      'projects:branches': ok({ branches: ['main', 'dev'], current: 'main', base: 'dev' }),
      'sandboxes:recipe': recipe,
    });
    const { view, name, branch, from, create } = creating({ answer: undefined });
    expect(from.textContent).toBe('—');
    await waitFor(() => expect(from.textContent).toBe('dev'));
    expect(view.getByText('Leave it empty to work on a detached copy of dev.')).toBeInstanceOf(
      HTMLElement,
    );
    expect(valueOf(branch)).toBe('');
    expect(create.hasAttribute('disabled')).toBe(true);
    fireEvent.change(name, { target: { value: 'Tela de Login' } });
    expect(valueOf(branch)).toBe('sandbox/tela-de-login');
    expect(create.hasAttribute('disabled')).toBe(false);
    expect(document.activeElement).toBe(name);
    await view.findByRole('textbox', { name: 'How the app starts' });
    expect(calls).toStrictEqual([
      { channel: 'sandboxes:recipe', input: { project: shop } },
      { channel: 'projects:branches', input: { path: shop } },
    ]);
  });

  test('[NEWSAN-BUS-U02] creating hands over the trimmed name, the branch it starts from and its own branch; a refusal shows why', async () => {
    mainAnswering({
      'projects:branches': ok({ branches: ['main', 'dev'], current: 'main', base: null }),
      'sandboxes:recipe': recipe,
    });
    const main: { answer: string | undefined } = { answer: 'A branch sandbox/login já existe.' };
    const { created, view, name, branch, from, create } = creating(main);
    await waitFor(() => expect(from.textContent).toBe('main'));
    fireEvent.change(name, { target: { value: '  Login  ' } });
    fireEvent.click(from);
    fireEvent.click(view.getByText('dev'));
    expect(from.textContent).toBe('dev');
    fireEvent.click(create);
    expect(await view.findByText('A branch sandbox/login já existe.')).toBeInstanceOf(HTMLElement);
    main.answer = undefined;
    fireEvent.change(branch, { target: { value: '  feat/login ' } });
    fireEvent.click(create);
    await waitFor(() => expect(view.queryByText('A branch sandbox/login já existe.')).toBe(null));
    expect(created).toStrictEqual([
      { project: shop, name: 'Login', from: 'dev', branch: 'sandbox/login' },
      { project: shop, name: 'Login', from: 'dev', branch: 'feat/login' },
    ]);
  });

  test('[NEWSAN-BUS-U03] an emptied branch makes a detached copy (no branch)', async () => {
    mainAnswering({
      'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
      'sandboxes:recipe': recipe,
    });
    const { created, name, branch, from, create } = creating({ answer: undefined });
    await waitFor(() => expect(from.textContent).toBe('main'));
    fireEvent.change(name, { target: { value: 'Solta' } });
    fireEvent.change(branch, { target: { value: '   ' } });
    fireEvent.click(create);
    await waitFor(() =>
      expect(created).toStrictEqual([{ project: shop, name: 'Solta', from: 'main', branch: null }]),
    );
  });

  test('[NEWSAN-BUS-U04] with nothing to start from (a loose HEAD and no base), it cannot be created', async () => {
    const calls = mainAnswering({
      'projects:branches': ok({ branches: [], current: null, base: null }),
      'sandboxes:recipe': recipe,
    });
    const { name, from, create } = creating({ answer: undefined });
    await waitFor(() => expect(calls).toHaveLength(2));
    fireEvent.change(name, { target: { value: 'Login' } });
    expect(from.textContent).toBe('—');
    expect(create.hasAttribute('disabled')).toBe(true);
  });
});
