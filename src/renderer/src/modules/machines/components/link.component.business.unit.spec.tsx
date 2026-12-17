import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Link } from '../hooks/use-link.hook';
import { LinkComponent } from './link.component';

/** O fluxo de ligar, no passo e com o rascunho dados, com cada ação anotada. */
function linkOf(extra: Partial<Link> = {}) {
  const done: string[] = [];
  const link: Link = {
    flow: { step: 'address' },
    draft: { name: '', host: '', user: '', port: '' },
    invalid: ['name', 'host'],
    address: '',
    error: undefined,
    trustFailure: undefined,
    refused: false,
    checking: undefined,
    start: () => done.push('start'),
    close: () => done.push('close'),
    edit: (field, value) => done.push(`${field}=${value}`),
    back: () => done.push('back'),
    test: () => done.push('test'),
    trust: () => done.push('trust'),
    add: () => done.push('add'),
    check: (machine) => done.push(`check ${machine.id}`),
    reconnect: () => done.push('reconnect'),
    ...extra,
  };
  return { link, done };
}

describe('LinkComponent', () => {
  test('[LINK0-BUS-U01] closed, nothing shows', () => {
    const { container } = render(
      <LinkComponent link={linkOf({ flow: { step: 'closed' } }).link} />,
    );
    expect(container.innerHTML).toBe('');
  });

  test('[LINK0-BUS-U02] the address step: a window with the requirement in one sentence, the four fields each with its hint, and the test waiting for a name and a host', () => {
    document.documentElement.lang = 'en';
    const { link, done } = linkOf();
    const { container } = render(<LinkComponent link={link} />);
    const view = within(container);
    expect(container.querySelector('header')?.textContent).toBe('Add a machine');
    expect(
      view.getByText(
        'The machine needs the Verbo server installed and running, and has to accept your ssh key (no password).',
      ).className,
    ).toBe('text-xs text-muted');
    expect(
      view.getAllByRole('textbox').map((field) => field.getAttribute('aria-label')),
    ).toStrictEqual(['Name', 'Host', 'User', 'Port']);
    expect(view.getByText('The name, the IP or the alias from ~/.ssh/config.').className).toBe(
      'text-xs text-faint',
    );
    expect(
      view.getAllByText('Optional: empty, the one ssh uses.').map((hint) => hint.className),
    ).toStrictEqual(['text-xs text-faint', 'text-xs text-faint']);
    expect(view.getByText('Test').hasAttribute('disabled')).toBe(true);
    fireEvent.change(view.getByRole('textbox', { name: 'Host' }), {
      target: { value: 'fazenda.local' },
    });
    fireEvent.keyDown(view.getByRole('textbox', { name: 'Host' }), { key: 'Enter' });
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(done).toStrictEqual(['host=fazenda.local', 'close']);
  });

  test('[LINK0-BUS-U03] a field typed wrong turns its hint into the warning of the catalogue, in red; an empty one keeps the hint; all valid, Enter or the button tests', () => {
    document.documentElement.lang = 'pt';
    const wrong = linkOf({
      draft: { name: 'Fazenda', host: '-oProxyCommand', user: '', port: '70000' },
      invalid: ['host', 'user', 'port'],
    });
    const { container, rerender } = render(<LinkComponent link={wrong.link} />);
    const view = within(container);
    expect(
      view.getByText(
        'Use só letras, dígitos, ponto, dois-pontos, sublinhado e hífen, sem começar com hífen.',
      ).className,
    ).toBe('text-xs text-danger');
    expect(view.getByText('Use uma porta de 1 a 65535.').className).toBe('text-xs text-danger');
    expect(view.getByText('Opcional: vazio, o que o ssh usa.').className).toBe(
      'text-xs text-faint',
    );
    expect(view.getByText('Como ela aparece no app.').className).toBe('text-xs text-faint');
    const valid = linkOf({
      draft: { name: 'Fazenda', host: 'fazenda.local', user: '', port: '' },
      invalid: [],
      error: 'O ssh não está instalado.',
    });
    rerender(<LinkComponent link={valid.link} />);
    expect(view.getByText('O ssh não está instalado.').className).toBe('text-xs text-danger');
    fireEvent.keyDown(view.getByRole('textbox', { name: 'Nome' }), { key: 'Enter' });
    fireEvent.click(view.getByText('Testar'));
    expect(valid.done).toStrictEqual(['test', 'test']);
    document.documentElement.lang = 'en';
  });

  test('[LINK0-BUS-U04] testing waits saying which address goes over ssh; tested, it shows what was found and the next step', () => {
    document.documentElement.lang = 'en';
    const testing = linkOf({ flow: { step: 'testing' }, address: 'ana@fazenda.local' });
    const { container, rerender } = render(<LinkComponent link={testing.link} />);
    const view = within(container);
    expect(view.getByText('Testing ana@fazenda.local over ssh…').className).toBe(
      'text-xs text-muted',
    );
    expect(container.querySelector('svg[data-icon="loading"]')?.getAttribute('class')).toBe(
      'lucide lucide-loader-circle lucide-loader-2 shrink-0 size-4 text-accent animate-spin',
    );
    const tested = linkOf({
      flow: {
        step: 'tested',
        busy: false,
        probe: { outcome: 'stopped', detail: '', keys: [], changed: false, server: null },
      },
    });
    rerender(<LinkComponent link={tested.link} />);
    expect(view.getByText('The server is installed, but not running').tagName).toBe('P');
    fireEvent.click(view.getByText('Test again'));
    expect(tested.done).toStrictEqual(['test']);
  });

  test('[LINK0-BUS-U05] checking the key of a machine already linked, the window says of which machine, starts on the test of its address and shows its key with no address to change', () => {
    document.documentElement.lang = 'en';
    const checking = { id: 'fazenda', name: 'Fazenda' };
    const testing = linkOf({ flow: { step: 'testing' }, address: 'ana@fazenda.local', checking });
    const { container, rerender } = render(<LinkComponent link={testing.link} />);
    const view = within(container);
    expect(container.querySelector('header')?.textContent).toBe('Check the key of Fazenda');
    expect(view.getByText('Testing ana@fazenda.local over ssh…').tagName).toBe('P');
    const tested = linkOf({
      checking,
      flow: {
        step: 'tested',
        busy: false,
        probe: {
          outcome: 'untrusted',
          detail: '',
          keys: [{ type: 'ssh-rsa', fingerprint: `SHA256:${'A'.repeat(43)}` }],
          changed: false,
          server: null,
        },
      },
    });
    rerender(<LinkComponent link={tested.link} />);
    expect(
      Array.from(container.querySelectorAll('pre'), (block) => block.textContent),
    ).toStrictEqual([`SHA256:${'A'.repeat(43)}`, 'ssh-keygen -lf /etc/ssh/ssh_host_rsa_key.pub']);
    expect(view.queryByText('Change the address')).toBe(null);
    fireEvent.click(view.getByText('Trust this machine'));
    expect(tested.done).toStrictEqual(['trust']);
  });

  test('[LINK0-BUS-U06] when the check cannot even test, the window says why: the machine left the list, or what the main process said, with a way to try again', () => {
    document.documentElement.lang = 'pt';
    const checking = { id: 'fazenda', name: 'Fazenda' };
    const gone = linkOf({ flow: { step: 'failed', gone: true }, checking });
    const { container, rerender } = render(<LinkComponent link={gone.link} />);
    const view = within(container);
    expect(container.querySelector('header')?.textContent).toBe('Conferir a chave de Fazenda');
    expect(view.getByText('Esta máquina não está mais na lista.').className).toBe(
      'text-xs text-danger',
    );
    expect(view.queryByText('Testar de novo')).toBe(null);
    const unread = linkOf({
      flow: { step: 'failed', gone: false },
      checking,
      error: 'A lista não se leu.',
    });
    rerender(<LinkComponent link={unread.link} />);
    expect(view.getByText('A lista não se leu.').className).toBe('text-xs text-danger');
    fireEvent.click(view.getByText('Testar de novo'));
    expect(unread.done).toStrictEqual(['check fazenda']);
    document.documentElement.lang = 'en';
  });
});
