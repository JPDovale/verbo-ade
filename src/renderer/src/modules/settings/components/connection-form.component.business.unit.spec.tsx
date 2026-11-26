import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { NewConnection } from '../hooks/use-connections.hook';
import { ConnectionFormComponent } from './connection-form.component';

/** O `onAdd` do formulário: anota cada conta pedida e responde `outcome.next`. */
function adding() {
  const added: NewConnection[] = [];
  const outcome: { next: AppError | undefined } = { next: undefined };
  const onAdd = (connection: NewConnection) => {
    added.push(connection);
    return Promise.resolve(outcome.next);
  };
  return { added, outcome, onAdd };
}

/** O formulário como quem usa o app o vê: as escolhas, os campos, o botão e a mensagem. */
function formOf(container: HTMLElement) {
  const view = within(container);
  return {
    choices: view.getAllByRole('group').map((group) => ({
      label: group.getAttribute('aria-label'),
      options: within(group)
        .getAllByRole('button')
        .map((option) => `${option.textContent}:${option.getAttribute('aria-pressed')}`),
    })),
    fields: Array.from(container.querySelectorAll('label')).map((field) => ({
      label: field.textContent,
      type: field.querySelector('input')?.getAttribute('type'),
      placeholder: field.querySelector('input')?.getAttribute('placeholder'),
      value: field.querySelector('input')?.value,
    })),
    submit: view.getByText('Adicionar conta').hasAttribute('disabled'),
    messages: Array.from(container.querySelectorAll('p')).map((message) => message.textContent),
  };
}

function type(container: HTMLElement, label: string, value: string): void {
  fireEvent.change(within(container).getByLabelText(label), { target: { value } });
}

const harness = (claude: boolean) => ({
  label: 'Harness',
  options: [`Claude Code:${claude}`, `Codex:${!claude}`],
});
const login = (subscription: boolean) => ({
  label: 'Login',
  options: [`Assinatura:${subscription}`, `API key:${!subscription}`],
});
const labelField = (value: string) => ({
  label: 'Rótulo',
  type: 'text',
  placeholder: 'Pessoal, Trabalho…',
  value,
});
const keyField = (value: string) => ({
  label: 'API key',
  type: 'password',
  placeholder: '',
  value,
});

describe('ConnectionFormComponent', () => {
  test('[STFRMC-BUS-U01] starts on Claude Code by subscription, with an empty label and the button disabled', () => {
    const { container } = render(<ConnectionFormComponent onAdd={adding().onAdd} />);
    expect(formOf(container)).toStrictEqual({
      choices: [harness(true), login(true)],
      fields: [labelField('')],
      submit: true,
      messages: [],
    });
    expect(container.firstElementChild?.className).toBe('flex flex-col gap-2 items-start');
    expect(within(container).getByText('Adicionar conta').className).toBe(
      'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold transition disabled:opacity-40 bg-accent text-background hover:opacity-90',
    );
    expect(
      within(container).getByText('Adicionar conta').querySelector('svg')?.getAttribute('class'),
    ).toBe('lucide lucide-plus size-3.5');
  });

  test('[STFRMC-BUS-U02] a subscription account only needs a label that is not blank', () => {
    const { container } = render(<ConnectionFormComponent onAdd={adding().onAdd} />);
    type(container, 'Rótulo', '   ');
    expect(formOf(container).submit).toBe(true);
    type(container, 'Rótulo', 'Pessoal');
    expect(formOf(container).submit).toBe(false);
  });

  test('[STFRMC-BUS-U03] choosing Codex and API key shows the secret key field, needed to add', () => {
    const { container } = render(<ConnectionFormComponent onAdd={adding().onAdd} />);
    const view = within(container);
    fireEvent.click(view.getByText('Codex'));
    fireEvent.click(view.getByText('API key'));
    type(container, 'Rótulo', 'Trabalho');
    expect(formOf(container)).toStrictEqual({
      choices: [harness(false), login(false)],
      fields: [labelField('Trabalho'), keyField('')],
      submit: true,
      messages: [],
    });
    type(container, 'API key', 'sk-1');
    expect(formOf(container).submit).toBe(false);
    type(container, 'Rótulo', ' ');
    expect(formOf(container).submit).toBe(true);
  });

  test('[STFRMC-BUS-U04] adds a subscription account without a key and clears the label', async () => {
    const form = adding();
    const { container } = render(<ConnectionFormComponent onAdd={form.onAdd} />);
    const view = within(container);
    fireEvent.click(view.getByText('API key'));
    type(container, 'API key', 'sk-esquecida');
    fireEvent.click(view.getByText('Assinatura'));
    type(container, 'Rótulo', 'Pessoal');
    fireEvent.click(view.getByText('Adicionar conta'));
    await waitFor(() => expect(formOf(container).fields).toStrictEqual([labelField('')]));
    expect(form.added).toStrictEqual([
      { provider: 'claude-code', auth: 'subscription', label: 'Pessoal' },
    ]);
    expect(formOf(container).submit).toBe(true);
  });

  test('[STFRMC-BUS-U05] adds an API key account with its key and clears the label and the key', async () => {
    const form = adding();
    const { container } = render(<ConnectionFormComponent onAdd={form.onAdd} />);
    const view = within(container);
    fireEvent.click(view.getByText('Codex'));
    fireEvent.click(view.getByText('API key'));
    type(container, 'Rótulo', 'Trabalho');
    type(container, 'API key', 'sk-1');
    fireEvent.click(view.getByText('Adicionar conta'));
    await waitFor(() =>
      expect(formOf(container).fields).toStrictEqual([labelField(''), keyField('')]),
    );
    expect(form.added).toStrictEqual([
      { provider: 'codex', auth: 'api-key', label: 'Trabalho', apiKey: 'sk-1' },
    ]);
  });

  test('[STFRMC-BUS-U06] a refused account shows why, keeps the label, clears the key, and a later success hides it', async () => {
    const form = adding();
    form.outcome.next = { code: 'connection-invalid', message: 'Rótulo repetido.' };
    const { container } = render(<ConnectionFormComponent onAdd={form.onAdd} />);
    const view = within(container);
    fireEvent.click(view.getByText('API key'));
    type(container, 'Rótulo', 'Pessoal');
    type(container, 'API key', 'sk-1');
    fireEvent.click(view.getByText('Adicionar conta'));
    const message = await view.findByText('Rótulo repetido.');
    expect(message.className).toBe('text-base font-semibold text-muted');
    expect(formOf(container).fields).toStrictEqual([labelField('Pessoal'), keyField('')]);
    form.outcome.next = undefined;
    type(container, 'API key', 'sk-2');
    fireEvent.click(view.getByText('Adicionar conta'));
    await waitFor(() => expect(formOf(container).messages).toStrictEqual([]));
    expect(formOf(container).fields).toStrictEqual([labelField(''), keyField('')]);
    expect(form.added).toStrictEqual([
      { provider: 'claude-code', auth: 'api-key', label: 'Pessoal', apiKey: 'sk-1' },
      { provider: 'claude-code', auth: 'api-key', label: 'Pessoal', apiKey: 'sk-2' },
    ]);
  });
});
