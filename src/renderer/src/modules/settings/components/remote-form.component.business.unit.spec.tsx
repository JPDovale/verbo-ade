import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { RemoteForm } from '../hooks/use-servers.hook';
import { RemoteFormComponent } from './remote-form.component';

/** O formulário, com o que ele entrega e quantas vezes fechou anotados, e a resposta dada. */
function formOf(answer?: AppError) {
  document.documentElement.lang = 'en';
  const added: RemoteForm[] = [];
  const closed: string[] = [];
  const { container } = render(
    <RemoteFormComponent
      onAdd={(form) => {
        added.push(form);
        return Promise.resolve(answer);
      }}
      onClose={() => closed.push('close')}
    />,
  );
  return { view: within(container), added, closed };
}

/** Preenche os três campos. */
function fill(view: ReturnType<typeof within>): void {
  fireEvent.change(view.getByLabelText('Name'), { target: { value: 'VM' } });
  fireEvent.change(view.getByLabelText('Address (ws://host:port)'), {
    target: { value: 'ws://10.0.0.2:7420' },
  });
  fireEvent.change(view.getByLabelText('Pairing code'), { target: { value: 'K7P2' } });
}

describe('RemoteFormComponent', () => {
  test('[REMOTE-BUS-U01] the name, the address and the code; Add only with all three, and added the form closes', async () => {
    const { view, added, closed } = formOf();
    const add = view.getByRole('button', { name: 'Add' });
    expect(add.hasAttribute('disabled')).toBe(true);
    expect(document.activeElement).toBe(view.getByLabelText('Name'));
    fill(view);
    expect(add.hasAttribute('disabled')).toBe(false);
    fireEvent.click(add);
    expect(added).toStrictEqual([{ name: 'VM', address: 'ws://10.0.0.2:7420', code: 'K7P2' }]);
    await waitFor(() => expect(closed).toStrictEqual(['close']));
  });

  test('[REMOTE-BUS-U02] a refused pairing stays on screen with the form open; cancel closes it', async () => {
    const { view, closed } = formOf({ code: 'pairing-refused', message: 'Código inválido.' });
    fill(view);
    fireEvent.click(view.getByRole('button', { name: 'Add' }));
    expect((await view.findByText('Código inválido.')).className).toBe('text-xs text-danger');
    expect(view.getByLabelText('Pairing code').getAttribute('value')).toBe('K7P2');
    expect(closed).toStrictEqual([]);
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(closed).toStrictEqual(['close']);
  });
});
