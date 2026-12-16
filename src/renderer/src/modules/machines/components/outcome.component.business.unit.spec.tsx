import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { RemoteProbe } from '../../../../../shared/schemas/remote.schema';
import type { Link } from '../hooks/use-link.hook';
import { OutcomeComponent } from './outcome.component';

const FINGERPRINT = `SHA256:${'A'.repeat(43)}`;
const server = { id: 'srv-2', name: 'fazenda', version: '0.0.6', build: 'abc' };

/** O resultado de um teste, com o desfecho dado e o resto vazio. */
function probeOf(outcome: RemoteProbe['outcome'], extra: Partial<RemoteProbe> = {}): RemoteProbe {
  return { outcome, detail: '', keys: [], changed: false, server: null, ...extra };
}

/** O fluxo de ligar, com cada ação anotada. */
function linkOf(extra: Partial<Link> = {}) {
  const done: string[] = [];
  const link: Link = {
    flow: { step: 'address' },
    draft: { name: 'Fazenda', host: 'fazenda.local', user: 'ana', port: '' },
    invalid: [],
    address: 'ana@fazenda.local',
    error: undefined,
    refused: false,
    start: () => done.push('start'),
    close: () => done.push('close'),
    edit: () => done.push('edit'),
    back: () => done.push('back'),
    test: () => done.push('test'),
    trust: () => done.push('trust'),
    add: () => done.push('add'),
    ...extra,
  };
  return { link, done };
}

/** Os nomes dos botões à mostra, na ordem. */
function buttonsOf(container: HTMLElement): (string | null)[] {
  return within(container)
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? button.textContent);
}

/** Os comandos mostrados, na ordem. */
function commandsOf(container: HTMLElement): (string | null)[] {
  return Array.from(container.querySelectorAll('pre'), (block) => block.textContent);
}

describe('OutcomeComponent', () => {
  test('[OUTCOM-BUS-U01] ready says who answered, by name and version, and the next step is adding the machine', () => {
    document.documentElement.lang = 'en';
    const { link, done } = linkOf();
    const { container } = render(
      <OutcomeComponent busy={false} link={link} probe={probeOf('ready', { server })} />,
    );
    const view = within(container);
    expect(view.getByText('The server answered: fazenda, version 0.0.6.').tagName).toBe('P');
    expect(buttonsOf(container)).toStrictEqual(['Change the address', 'Add']);
    fireEvent.click(view.getByText('Add'));
    fireEvent.click(view.getByText('Change the address'));
    expect(done).toStrictEqual(['add', 'back']);
  });

  test('[OUTCOM-BUS-U02] an unknown key shows the fingerprints in code letters with their type, the command to see them on the machine, and the button to trust, which waits while busy', () => {
    document.documentElement.lang = 'en';
    const { link, done } = linkOf();
    const probe = probeOf('untrusted', {
      detail: 'Host key verification failed.',
      keys: [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }],
    });
    const { container, rerender } = render(
      <OutcomeComponent busy={false} link={link} probe={probe} />,
    );
    const view = within(container);
    expect(view.getByText('Check the key of this machine').tagName).toBe('P');
    expect(view.getByText(FINGERPRINT).className).toBe(
      'min-w-0 truncate text-xs text-text font-mono',
    );
    expect(view.getByText('ssh-ed25519').className).toBe('min-w-0 truncate text-xs text-faint');
    expect(commandsOf(container)).toStrictEqual([
      'ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub',
    ]);
    expect(view.getByText('Host key verification failed.').className).toBe(
      'text-xs text-faint font-mono',
    );
    expect(buttonsOf(container)).toStrictEqual([
      'Copy the command',
      'Change the address',
      'Test again',
      'Trust this machine',
    ]);
    fireEvent.click(view.getByText('Trust this machine'));
    fireEvent.click(view.getByText('Test again'));
    expect(done).toStrictEqual(['trust', 'test']);
    rerender(<OutcomeComponent busy link={link} probe={probe} />);
    expect(view.getByText('Trust this machine').hasAttribute('disabled')).toBe(true);
  });

  test('[OUTCOM-BUS-U03] a key that changed is a strong warning with no way to trust from here; a machine that showed another key just then says nothing was saved', () => {
    document.documentElement.lang = 'en';
    const keys = [{ type: 'ssh-ed25519', fingerprint: FINGERPRINT }];
    const changed = render(
      <OutcomeComponent
        busy={false}
        link={linkOf().link}
        probe={probeOf('untrusted', { keys, changed: true })}
      />,
    );
    expect(within(changed.container).getByText(/^The key of this machine CHANGED/).className).toBe(
      'text-sm text-danger',
    );
    expect(buttonsOf(changed.container)).toStrictEqual(['Change the address', 'Test again']);
    expect(within(changed.container).getByText(FINGERPRINT).tagName).toBe('SPAN');
    const refused = render(
      <OutcomeComponent
        busy={false}
        link={linkOf({ refused: true }).link}
        probe={probeOf('untrusted', { keys })}
      />,
    );
    expect(
      within(refused.container).getByText(
        'The machine showed another key just now, so nothing was saved. Test again.',
      ).className,
    ).toBe('text-xs text-danger');
  });

  test('[OUTCOM-BUS-U04] keys that cannot be read from here ask to connect once from the terminal, with the address in the command', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <OutcomeComponent busy={false} link={linkOf().link} probe={probeOf('untrusted')} />,
    );
    expect(commandsOf(container)).toStrictEqual(['ssh ana@fazenda.local']);
    expect(buttonsOf(container)).toStrictEqual([
      'Copy the command',
      'Change the address',
      'Test again',
    ]);
  });

  test('[OUTCOM-BUS-U05] without access, without the server or with it stopped, the command to run is in a block that copies, in Portuguese too', () => {
    document.documentElement.lang = 'pt';
    const link = linkOf().link;
    const denied = render(
      <OutcomeComponent busy={false} link={link} probe={probeOf('unauthorized')} />,
    );
    expect(
      within(denied.container).getByText('O ssh não aceitou nenhuma chave deste aparelho').tagName,
    ).toBe('P');
    expect(commandsOf(denied.container)).toStrictEqual(['ssh-copy-id ana@fazenda.local']);
    const missing = render(
      <OutcomeComponent busy={false} link={link} probe={probeOf('missing')} />,
    );
    expect(commandsOf(missing.container)).toStrictEqual([
      'tar -xzf verbo-ade-server-<versão>-linux-x64.tar.gz\ncd verbo-ade-server\n./install.sh',
    ]);
    expect(within(missing.container).getByText('Página de releases').getAttribute('href')).toBe(
      'https://github.com/JPDovale/verbo-ade/releases',
    );
    const stopped = render(
      <OutcomeComponent busy={false} link={link} probe={probeOf('stopped')} />,
    );
    expect(commandsOf(stopped.container)).toStrictEqual(['systemctl --user start verbo-ade']);
    expect(buttonsOf(stopped.container)).toStrictEqual([
      'Copiar o comando',
      'Mudar o endereço',
      'Testar de novo',
    ]);
    document.documentElement.lang = 'en';
  });

  test('[OUTCOM-BUS-U06] offline and incompatible say what to check, with what ssh said discreet below and a failed call in red', () => {
    document.documentElement.lang = 'en';
    const offline = render(
      <OutcomeComponent
        busy={false}
        link={linkOf({ error: 'Could not save.' }).link}
        probe={probeOf('offline', {
          detail: 'ssh: connect to host fazenda.local port 22: timed out',
        })}
      />,
    );
    const view = within(offline.container);
    expect(view.getByText('The machine did not answer').tagName).toBe('P');
    expect(
      view.getByText('Check the address, the port and the network, and test again.').className,
    ).toBe('text-xs text-muted');
    expect(view.getByText('ssh: connect to host fazenda.local port 22: timed out').className).toBe(
      'text-xs text-faint font-mono',
    );
    expect(view.getByText('Could not save.').className).toBe('text-xs text-danger');
    expect(commandsOf(offline.container)).toStrictEqual([]);
    const other = render(
      <OutcomeComponent busy={false} link={linkOf().link} probe={probeOf('incompatible')} />,
    );
    expect(
      within(other.container).getByText('The server there speaks another version').tagName,
    ).toBe('P');
    expect(buttonsOf(other.container)).toStrictEqual(['Change the address', 'Test again']);
  });

  test('[OUTCOM-BUS-U07] ready without knowing who answered still lets the machine be added', () => {
    document.documentElement.lang = 'en';
    const { container } = render(
      <OutcomeComponent busy link={linkOf().link} probe={probeOf('ready')} />,
    );
    expect(within(container).getByText('The server answered.').tagName).toBe('P');
    expect(within(container).getByText('Add').hasAttribute('disabled')).toBe(true);
  });
});
