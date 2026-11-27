import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { McpForm } from '../hooks/use-mcps.hook';
import { ServerFormComponent } from './server-form.component';

/** O formulário, com o que ele entrega e quantas vezes fechou anotados, e a resposta dada. */
function formOf(answer?: AppError) {
  document.documentElement.lang = 'en';
  const added: McpForm[] = [];
  const closed: string[] = [];
  const { container } = render(
    <ServerFormComponent
      onAdd={(form) => {
        added.push(form);
        return Promise.resolve(answer);
      }}
      onClose={() => closed.push('close')}
    />,
  );
  return { view: within(container), added, closed };
}

describe('ServerFormComponent', () => {
  test('[STSVFC-BUS-U01] a server by its HTTP address: the name, the URL and the headers; added, the form closes', async () => {
    const { view, added, closed } = formOf();
    const add = view.getByRole('button', { name: 'Add' });
    expect(add.hasAttribute('disabled')).toBe(true);
    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'linear' } });
    fireEvent.change(view.getByLabelText('URL'), {
      target: { value: 'https://mcp.linear.app/mcp' },
    });
    fireEvent.change(view.getByLabelText('Headers'), { target: { value: 'Authorization: x' } });
    fireEvent.click(add);
    expect(added).toStrictEqual([
      {
        name: 'linear',
        transport: 'http',
        command: '',
        env: '',
        url: 'https://mcp.linear.app/mcp',
        headers: 'Authorization: x',
      },
    ]);
    await waitFor(() => expect(closed).toStrictEqual(['close']));
  });

  test('[STSVFC-BUS-U02] what is wrong stays on screen, the form open; cancel closes it', async () => {
    const { view, closed } = formOf({ code: 'invalid-mcp', message: 'url: Invalid URL' });
    fireEvent.change(view.getByLabelText('Name'), { target: { value: 'linear' } });
    fireEvent.change(view.getByLabelText('URL'), { target: { value: 'nada' } });
    fireEvent.click(view.getByRole('button', { name: 'Add' }));
    expect((await view.findByText('url: Invalid URL')).className).toBe('text-xs text-danger');
    expect(view.getByLabelText('Name').getAttribute('value')).toBe('linear');
    expect(closed).toStrictEqual([]);
    fireEvent.click(view.getByRole('button', { name: 'Cancel' }));
    expect(closed).toStrictEqual(['close']);
  });
});
